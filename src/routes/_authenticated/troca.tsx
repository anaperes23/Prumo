import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Check } from "lucide-react";
import type { ReactElement } from "react";
import { useState } from "react";
import { z } from "zod";

import { Amount, BackBar, Caps, CARD, Hero, LINK, PILL } from "@/components/app/chrome";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useProfileUpdate } from "@/hooks/use-profile";
import type { Swap } from "@/hooks/use-swap";
import { useSwap } from "@/hooks/use-swap";
import { installmentFor, swapDeadline } from "@/lib/finance/loans";
import {
  formatDecimal,
  formatReais,
  formatShortDay,
  formatWhole,
  parseRate,
  toIsoDate,
} from "@/lib/format";
import { cn } from "@/lib/utils";

const searchSchema = z.object({ passos: z.string().optional() });
type Search = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/_authenticated/troca")({
  validateSearch: (raw): Search => {
    const parsed = searchSchema.safeParse(raw);
    return parsed.success ? parsed.data : {};
  },
  head: () => ({
    meta: [
      { title: "Trocar empréstimo — Prumo" },
      { name: "description", content: "Compare a parcela de hoje com ofertas de outros bancos." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SwapScreen,
});

const EXAMPLE_NOTE =
  "Exemplo: o empréstimo, os bancos e as taxas desta tela são fictícios, para mostrar como a troca funciona.";
const MAXIMUM_RATE = 30;

function rate(value: number): string {
  return `${formatDecimal(value)}%`;
}

function Offers({ swap }: Readonly<{ swap: Swap }>): ReactElement {
  const { save, pending } = useProfileUpdate();
  const navigate = useNavigate();
  const { loan, chosen } = swap;
  const [cheapest] = swap.offers;
  return (
    <>
      <BackBar to="/inicio" label="Início" />
      <main className="px-5">
        <h1 className="text-[28px] leading-[34px] font-semibold">Trocar empréstimo</h1>
        <p className="mt-1 text-[15px]">
          Seu empréstimo no {loan.bankName} está caro. Outro banco pode quitar e cobrar menos.
        </p>
      </main>
      <Hero className="mt-3">
        <p className="text-[15px]">Com {chosen.short}, sua parcela cai</p>
        <p>
          <Amount value={formatWhole(chosen.saving)} className="text-[40px]" />{" "}
          <span>a menos por mês</span>
        </p>
        <div className="mt-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 text-sm">
          <span>Hoje, {loan.bankName}</span>
          <span className="h-2.5 rounded-full bg-primary-foreground" />
          <span className="money font-semibold">{formatReais(swap.installment)}</span>
          <span>{chosen.short}</span>
          <span className="h-2.5 rounded-full bg-primary-foreground/25">
            <span
              className="block h-full rounded-full bg-highlight"
              style={{ width: `${String((chosen.installment / swap.installment) * 100)}%` }}
            />
          </span>
          <span className="money font-semibold">{formatReais(chosen.installment)}</span>
        </div>
        <p className="mt-3 text-[13px]">
          {formatReais(chosen.totalSaving)} a menos até o fim, nas {String(loan.installments)}{" "}
          parcelas que faltam.
        </p>
      </Hero>

      <main className="grid gap-3 px-5 pt-5">
        <Caps>Seu empréstimo hoje</Caps>
        <section className={`${CARD} p-4`}>
          <p className="font-semibold">
            {loan.bankName} · {loan.kind}
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
            <div>
              <dt className="text-[13px] text-muted-foreground">Juros</dt>
              <dd className="money text-lg font-semibold">{rate(loan.monthlyRate)} ao mês</dd>
            </div>
            <div>
              <dt className="text-[13px] text-muted-foreground">Custo total (CET)</dt>
              <dd className="money text-lg font-semibold">{String(loan.yearlyCost)}% ao ano</dd>
            </div>
            <div>
              <dt className="text-[13px] text-muted-foreground">Falta pagar</dt>
              <dd className="money text-lg font-semibold">{formatReais(loan.balance)}</dd>
            </div>
            <div>
              <dt className="text-[13px] text-muted-foreground">Parcelas</dt>
              <dd className="money text-lg font-semibold">
                {String(loan.installments)} de {formatReais(swap.installment)}
              </dd>
            </div>
          </dl>
        </section>

        <div className="pt-2">
          <Caps>Ofertas, da mais barata para a mais cara</Caps>
          <p className="text-[13px] text-muted-foreground">
            A ordem segue o custo total (CET). Comissão não muda a ordem.
          </p>
        </div>
        {swap.offers.map((offer) => (
          <button
            key={offer.code}
            type="button"
            aria-pressed={offer.code === chosen.code}
            disabled={pending}
            onClick={() => {
              save({ loan_swap_offer: offer.code });
            }}
            className={cn(
              `${CARD} grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-2 p-4 text-left`,
              offer.code === chosen.code ? "border-primary" : "border-border",
            )}
          >
            <span
              className={cn(
                "grid size-5 place-items-center rounded-full border-2 border-primary",
                offer.code === chosen.code ? "" : "opacity-60",
              )}
            >
              {offer.code === chosen.code ? (
                <span className="size-2.5 rounded-full bg-primary" />
              ) : null}
            </span>
            <span className="min-w-0">
              <span className="block font-display text-[17px] font-semibold">{offer.name}</span>
              <span className="block text-[13px] text-muted-foreground">
                {rate(offer.monthlyRate)} ao mês · CET {String(offer.yearlyCost)}% ao ano
              </span>
              <span className="mt-1.5 flex flex-wrap gap-1.5">
                {offer.code === cheapest?.code ? (
                  <span className="rounded-full bg-highlight px-2 py-0.5 text-xs font-semibold text-highlight-foreground">
                    Mais barata
                  </span>
                ) : null}
                <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold">
                  {offer.commission ? "O Prumo recebe comissão" : "Sem comissão para o Prumo"}
                </span>
              </span>
            </span>
            <span className="text-right">
              <span className="money block text-xl font-semibold">
                {formatReais(offer.installment)}
              </span>
              <span className="block text-[13px] text-muted-foreground">por mês</span>
            </span>
          </button>
        ))}
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          Estimativa feita com o seu contrato. A taxa final sai da análise do banco. Na troca, o
          valor e o prazo não podem aumentar. {EXAMPLE_NOTE}
        </p>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            save({ loan_swap_hidden: true }, () => {
              void navigate({ to: "/inicio" });
            });
          }}
          className="h-11 w-fit cursor-pointer text-sm font-semibold underline underline-offset-4"
        >
          Não quero ver ofertas de troca
        </button>
        <Link to="/troca" search={{ passos: "1" }} className={PILL}>
          Continuar com {chosen.short}
        </Link>
        <p className="text-center text-[13px] text-muted-foreground">
          Você decide no app do banco. Nada muda até você aceitar.
        </p>
      </main>
    </>
  );
}

const STEPS: ReadonlyArray<readonly [string, string]> = [
  [
    "Você abre o app do banco novo",
    "Se ainda não tiver conta lá, o cadastro é feito no app deles.",
  ],
  [
    "Autoriza o banco novo a ver este empréstimo",
    "A autorização é dada no app deles. O Prumo não repassa seus dados.",
  ],
  [
    "O banco novo confirma a taxa",
    "O banco de hoje pode fazer uma contraproposta. Se fizer, compare aqui antes de decidir.",
  ],
  [
    "Você aceita, e o banco novo quita o de hoje",
    "Em até 5 dias úteis. As parcelas passam a ser pagas no banco novo.",
  ],
];

const PROMISES: ReadonlyArray<string> = [
  "O Prumo nunca pede a senha do banco.",
  "A ordem das ofertas segue só o custo total.",
  "Nada muda até você aceitar o contrato.",
];

function Steps({ swap }: Readonly<{ swap: Swap }>): ReactElement {
  const { save, pending } = useProfileUpdate();
  const navigate = useNavigate();
  return (
    <>
      <header className="flex h-14 items-center px-5">
        <Link to="/troca" search={{}} className="flex h-11 items-center text-[15px] font-semibold">
          ‹ Ofertas
        </Link>
      </header>
      <main className="grid gap-4 px-5">
        <div>
          <h1 className="text-[28px] leading-[34px] font-semibold">
            A troca acontece no app da {swap.chosen.short}
          </h1>
          <p className="mt-1 text-[15px]">São 4 passos. O Prumo acompanha daqui.</p>
        </div>
        <ol className="grid gap-4">
          {STEPS.map(([title, text], index) => (
            <li key={title} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3">
              <span className="money grid size-8 place-items-center rounded-full bg-primary font-semibold text-primary-foreground">
                {String(index + 1)}
              </span>
              <span>
                <span className="block font-semibold">{title}</span>
                <span className="block text-[13px] leading-relaxed text-muted-foreground">
                  {text}
                </span>
              </span>
            </li>
          ))}
        </ol>
        <ul className={`${CARD} grid gap-2.5 p-4`}>
          {PROMISES.map((promise) => (
            <li key={promise} className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 text-[15px]">
              <Check className="mt-0.5 size-4 text-primary" />
              {promise}
            </li>
          ))}
        </ul>
        <p className="text-[13px] leading-relaxed text-muted-foreground">{EXAMPLE_NOTE}</p>
        <button
          type="button"
          className={PILL}
          disabled={pending}
          onClick={() => {
            save(
              { loan_swap_offer: swap.chosen.code, loan_swap_opened_at: new Date().toISOString() },
              () => {
                void navigate({ to: "/troca", search: {} });
              },
            );
          }}
        >
          Abri o pedido na {swap.chosen.short}
        </button>
        <Link
          to="/troca"
          search={{}}
          className="mx-auto flex h-11 items-center font-semibold underline underline-offset-4"
        >
          Agora não
        </Link>
      </main>
    </>
  );
}

const MARK = "grid size-7 place-items-center rounded-full border-2 border-primary";
const DONE_MARK = `${MARK} bg-primary text-primary-foreground`;

function Tracking({ swap }: Readonly<{ swap: Swap }>): ReactElement {
  const { save, pending } = useProfileUpdate();
  const navigate = useNavigate();
  const [counter, setCounter] = useState("");
  const { loan, chosen } = swap;
  const opened = swap.openedAt === null ? new Date() : new Date(swap.openedAt);
  const accepted = swap.stage === "aceito";
  const counterRate = parseRate(counter);
  const counterInstallment =
    counterRate !== null && counterRate > 0 && counterRate <= MAXIMUM_RATE
      ? installmentFor(loan.balance, counterRate, loan.installments)
      : null;
  const counterDifference =
    counterInstallment === null ? 0 : counterInstallment - chosen.installment;

  return (
    <>
      <BackBar to="/inicio" label="Início" />
      <main className="px-5">
        <h1 className="text-[28px] leading-[34px] font-semibold">Troca em andamento</h1>
        <p className="mt-1 text-[15px]">
          {loan.bankName} → {chosen.name} · pedido em {formatShortDay(toIsoDate(opened))}
        </p>
      </main>
      <Hero className="mt-3">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <p className="text-[13px]">Prazo</p>
            <p className="money text-[22px] leading-tight font-bold">
              até {formatShortDay(toIsoDate(swapDeadline(opened)))}
            </p>
          </div>
          <div>
            <p className="text-[13px]">Nova parcela</p>
            <p className="money text-[22px] leading-tight font-bold">
              {formatReais(chosen.installment)}
            </p>
          </div>
        </div>
        <p className="mt-3 text-[13px]">
          A troca leva até 5 dias úteis. São {formatReais(chosen.saving)} a menos por mês.
        </p>
      </Hero>

      <main className="grid gap-1 px-5 pt-4">
        <ul>
          <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 border-b border-border py-3.5">
            <span className={DONE_MARK}>
              <Check className="size-4" />
            </span>
            <span>
              <span className="block font-semibold">Você abriu o pedido na {chosen.short}</span>
              <span className="block text-[13px] text-muted-foreground">
                {formatShortDay(toIsoDate(opened))}
              </span>
            </span>
          </li>
          <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 border-b border-border py-3.5">
            <span className={accepted ? DONE_MARK : `${MARK} bg-highlight`}>
              {accepted ? <Check className="size-4" /> : "?"}
            </span>
            {accepted ? (
              <span>
                <span className="block font-semibold">Você aceitou o contrato</span>
                <span className="block text-[13px] text-muted-foreground">
                  Você confirmou aqui.{" "}
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      save({ loan_swap_accepted_at: null });
                    }}
                    className={`${LINK} cursor-pointer`}
                  >
                    Desfazer
                  </button>
                </span>
              </span>
            ) : (
              <span>
                <span className="block font-semibold">
                  Você já aceitou o contrato na {chosen.short}?
                </span>
                <span className="block text-[13px] text-muted-foreground">
                  O Prumo não vê o que acontece dentro do banco.
                </span>
                <span className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      save({ loan_swap_accepted_at: new Date().toISOString() });
                    }}
                    className="h-11 cursor-pointer rounded-full bg-primary px-5 font-semibold text-primary-foreground"
                  >
                    Já aceitei
                  </button>
                </span>
              </span>
            )}
          </li>
          <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 border-b border-border py-3.5">
            <span className={MARK} />
            <span>
              <span className="block font-semibold">{loan.bankName} quitado</span>
              <span className="block text-[13px] text-muted-foreground">
                Aparece aqui quando o extrato mostrar a quitação.
              </span>
            </span>
          </li>
          <li className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 py-3.5">
            <span className={MARK} />
            <span>
              <span className="block font-semibold">Parcela nova na {chosen.short}</span>
              <span className="block text-[13px] text-muted-foreground">
                {formatReais(chosen.installment)}, a partir da primeira que vencer depois da troca.
              </span>
            </span>
          </li>
        </ul>

        <section className={`${CARD} mt-2 grid gap-2 p-4`}>
          <Label htmlFor="counter-rate" className="font-display text-base font-semibold">
            O {loan.bankName} fez contraproposta?
          </Label>
          <p className="text-[13px] text-muted-foreground">
            Digite a taxa ao mês e eu comparo com a da {chosen.short}.
          </p>
          <Input
            id="counter-rate"
            inputMode="decimal"
            placeholder="3,2"
            className="h-12 rounded-field"
            value={counter}
            onChange={(event) => {
              setCounter(event.target.value);
            }}
          />
          {counterInstallment === null ? null : (
            <p className="text-[15px]">
              Com {rate(counterRate ?? 0)} ao mês, a parcela no {loan.bankName} ficaria{" "}
              {formatReais(counterInstallment)}:{" "}
              {counterDifference === 0
                ? `igual à da ${chosen.short}.`
                : `${formatReais(Math.abs(counterDifference))} ${counterDifference > 0 ? "a mais" : "a menos"} que na ${chosen.short}.`}
            </p>
          )}
        </section>
        <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{EXAMPLE_NOTE}</p>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            save(
              { loan_swap_offer: null, loan_swap_opened_at: null, loan_swap_accepted_at: null },
              () => {
                void navigate({ to: "/inicio" });
              },
            );
          }}
          className="h-11 w-fit cursor-pointer font-semibold underline underline-offset-4"
        >
          Desisti da troca
        </button>
      </main>
    </>
  );
}

function SwapScreen() {
  const swap = useSwap();
  const { passos } = Route.useSearch();
  if (swap === null) {
    return (
      <>
        <BackBar to="/inicio" label="Início" />
        <p className="px-5 pt-2 text-base">
          Não há ofertas de troca de empréstimo para você agora.
        </p>
      </>
    );
  }
  if (swap.stage !== "ofertas") {
    return <Tracking swap={swap} />;
  }
  return passos === undefined ? <Offers swap={swap} /> : <Steps swap={swap} />;
}
