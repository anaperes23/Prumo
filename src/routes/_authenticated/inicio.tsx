import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, Link2, Settings2 } from "lucide-react";
import type { ReactElement } from "react";
import { useState } from "react";
import { z } from "zod";

import { SecretaryAvatar } from "@/components/app/bits";
import { Amount, AskBar, Caps, CARD, Hero, PILL, TopBar } from "@/components/app/chrome";
import { ConnectBanks } from "@/components/app/connect-banks";
import { LimitSettings } from "@/components/app/limit-settings";
import { useAccount, useFeatures, useFinance, useLimit, usePlan } from "@/hooks/use-finance";
import { useInvestments } from "@/hooks/use-accounts";
import { useSwap } from "@/hooks/use-swap";
import { profileOptions } from "@/lib/account";
import { shiftMonth } from "@/lib/finance/analysis";
import type { LimitDetail, Scheduled } from "@/lib/finance/daily-limit";
import { biggestGroupRise, groupTotals } from "@/lib/finance/groups";
import type { Note, Outlook } from "@/lib/finance/outlook";
import { buildNotes } from "@/lib/finance/outlook";
import {
  formatDay,
  formatMoney,
  formatMonthName,
  formatReais,
  formatShortDay,
  formatWhole,
  fromIsoDate,
  toIsoDate,
} from "@/lib/format";
import { ofSecretary, readSecretary } from "@/lib/secretary";
import type { FeatureCode } from "@/lib/shortcuts";
import { isFeatureVisible } from "@/lib/shortcuts";

const searchSchema = z.object({ conectar: z.string().optional() });
type Search = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/_authenticated/inicio")({
  validateSearch: (raw): Search => {
    const parsed = searchSchema.safeParse(raw);
    return parsed.success ? parsed.data : {};
  },
  head: () => ({
    meta: [
      { title: "Início — Prumo" },
      {
        name: "description",
        content: "Seu saldo, quanto cabe por dia até o salário e onde dá para poupar.",
      },
      { property: "og:title", content: "Início — Prumo" },
      {
        property: "og:description",
        content: "Seu saldo, quanto cabe por dia até o salário e onde dá para poupar.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

const TOP_CUTS = 3;
const NOTE_CARD =
  "flex min-h-24 flex-col gap-1 rounded-card bg-foreground p-3 text-primary-foreground";
const CALC_ROW = "flex justify-between gap-4 border-t border-border py-2.5";

function total(items: ReadonlyArray<Scheduled>): number {
  return items.reduce((sum, item) => sum + Math.round(item.amount * 100), 0) / 100;
}

function isInvoice(item: Scheduled): boolean {
  return item.label.startsWith("Fatura ");
}

function paceText(outlook: Outlook, nextIncome: string): string {
  const pace = `No seu ritmo atual, de ${formatReais(Math.round(outlook.pace))} por dia,`;
  return outlook.covers
    ? `${pace} o dinheiro chega até ${formatShortDay(nextIncome)}.`
    : `${pace} o dinheiro acaba em ${formatShortDay(outlook.lastsUntil)}.`;
}

interface BarsProps {
  readonly detail: LimitDetail;
  readonly pace: number;
}

// Today's spending and the usual pace as two bars, with the day's limit as a lima mark.
function PaceBars({ detail, pace }: BarsProps): ReactElement {
  const limit = detail.limit.amount;
  const scale = Math.max(1, limit, pace, detail.spentToday) * 1.2;
  const width = (value: number): string => `${String(Math.min(100, (value / scale) * 100))}%`;
  return (
    <div
      role="img"
      aria-label={`Gasto de hoje: ${formatMoney(detail.spentToday)}. Sua média: ${formatMoney(pace)} por dia. Limite: ${formatMoney(limit)} por dia.`}
      className="mt-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-2 text-[13px]"
    >
      <span>Hoje</span>
      <span className="relative h-2.5 rounded-full bg-primary-foreground/25">
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-primary-foreground"
          style={{ width: width(detail.spentToday) }}
        />
        <span
          className="absolute -top-2 h-11 w-[3px] rounded-full bg-highlight"
          style={{ left: width(limit) }}
        />
      </span>
      <span className="money text-right text-[15px] font-semibold">
        {formatReais(Math.round(detail.spentToday))}
      </span>
      <span>Média</span>
      <span className="relative h-2.5 rounded-full bg-primary-foreground/25">
        <span
          className="absolute inset-y-0 left-0 rounded-full bg-primary-foreground"
          style={{ width: width(pace) }}
        />
      </span>
      <span className="money text-right text-[15px] font-semibold">
        {formatReais(Math.round(pace))}
      </span>
    </div>
  );
}

function NoteCard({ note, riseGroup }: Readonly<{ note: Note; riseGroup: string }>): ReactElement {
  const body = (
    <>
      <span className="money text-lg leading-tight font-semibold">{note.headline}</span>
      <span className="text-[13px] leading-snug">{note.text}</span>
    </>
  );
  if (note.code === "video") {
    return (
      <Link to="/assinaturas" className={NOTE_CARD}>
        {body}
      </Link>
    );
  }
  if (note.code === "alta") {
    return (
      <Link to="/categoria/$grupo" params={{ grupo: riseGroup }} className={NOTE_CARD}>
        {body}
      </Link>
    );
  }
  return (
    <Link to="/dias" className={NOTE_CARD}>
      {body}
    </Link>
  );
}

function Home() {
  const { userId } = useAccount();
  const { data: profile } = useSuspenseQuery(profileOptions(userId));
  const finance = useFinance();
  const { data: investments } = useInvestments(userId);
  const features = useFeatures();
  const shows = (code: FeatureCode): boolean => isFeatureVisible(features, code);
  const limit = useLimit(finance);
  const plan = usePlan(finance, limit);
  const swap = useSwap();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [calculation, setCalculation] = useState(false);
  const [configuring, setConfiguring] = useState(false);

  function setConnecting(mode: string | undefined): void {
    void navigate({ to: ".", search: { conectar: mode }, replace: true, resetScroll: false });
  }

  const secretary = readSecretary(profile.secretary);
  const cash = finance.banks.filter((bank) => bank.hasAccount);
  const balance = cash.reduce((sum, bank) => sum + bank.balance, 0);
  const connected = cash.length > 0 || finance.cards.length > 0;
  const todayIso = toIsoDate(finance.today);
  const nextIncome = formatShortDay(limit.nextIncome);
  const bills = limit.bills.filter((item) => !isInvoice(item));
  const invoices = limit.bills.filter((item) => isInvoice(item));
  const groups = groupTotals(finance.entries, plan.monthKey);
  const rise = biggestGroupRise(groups);
  const videos = plan.subscriptions.filter((item) => item.video);
  const notes = buildNotes({
    outlook: plan.outlook,
    incomeDay: fromIsoDate(limit.nextIncome).getDate(),
    videoCount: videos.length,
    videoTotal: videos.reduce((sum, item) => sum + item.amount, 0),
    rise:
      rise === null
        ? null
        : {
            group: rise.group,
            amount: rise.change,
            previousMonth: formatMonthName(shiftMonth(plan.monthKey, -1)),
          },
  });
  const invoiceTotal = finance.cards.reduce((sum, card) => sum + card.invoice, 0);
  const nextDue =
    finance.cards
      .filter((card) => card.dueDate !== null && card.dueDate >= todayIso)
      .toSorted((first, second) => (first.dueDate ?? "").localeCompare(second.dueDate ?? ""))[0]
      ?.dueDate ?? null;
  const portfolio = investments.reduce((sum, row) => sum + (row.balance_cents ?? 0), 0) / 100;
  const swapSaving = swap !== null && swap.stage === "ofertas" ? swap.chosen.saving : 0;
  const accountCount = finance.banks.filter((bank) => bank.hasAccount).length;
  const cardCount = finance.cards.length;

  return (
    <>
      <TopBar />

      {connected ? (
        <Hero className="pt-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[15px]">Seu saldo</span>
            <button
              type="button"
              aria-expanded={calculation}
              onClick={() => {
                setCalculation(!calculation);
              }}
              className="-my-2 h-11 cursor-pointer text-sm font-semibold underline underline-offset-4"
            >
              {calculation ? "Fechar cálculo" : "Ver cálculo"}
            </button>
          </div>
          <p>
            <Amount value={formatWhole(Math.round(balance))} />
          </p>
          {cash.length > 0 ? (
            <ul className="mt-2 grid gap-1 text-[13px]">
              {cash.map((bank) => (
                <li key={bank.code} className="flex justify-between gap-3">
                  <span className="truncate">{bank.name}</span>
                  <span className="money shrink-0 font-semibold">{formatMoney(bank.balance)}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {shows("limite") ? (
            <>
              <PaceBars detail={limit} pace={plan.outlook.pace} />
              <div className="mt-2 flex items-center justify-between gap-3 text-[13px]">
                <p className="flex items-center gap-2">
                  <span className="h-3.5 w-[3px] rounded-full bg-highlight" />
                  <span>
                    Limite{" "}
                    <strong className="font-semibold">
                      {formatReais(Math.round(limit.limit.amount))}/dia
                    </strong>{" "}
                    até {nextIncome}
                  </span>
                </p>
                {shows("dias") ? (
                  <Link to="/dias" className="font-semibold underline underline-offset-4">
                    Ver seus dias
                  </Link>
                ) : null}
              </div>
            </>
          ) : null}
        </Hero>
      ) : (
        <Hero>
          <p className="text-[15px]">Seu saldo</p>
          <p>
            <Amount value="?" />
          </p>
          <p className="mt-1 text-[15px]">Ainda não sei. Falta enviar um extrato.</p>
        </Hero>
      )}

      <main className="grid gap-2.5 px-5 pt-3">
        {connected && calculation ? (
          <section className={`${CARD} money px-4 pt-1.5 pb-3 text-[15px]`}>
            <div className="flex justify-between gap-4 py-2.5">
              <span>Saldo nas contas</span>
              <span>{formatReais(Math.round(balance))}</span>
            </div>
            {limit.incomes.length > 0 ? (
              <div className={CALC_ROW}>
                <span>Receitas previstas</span>
                <span>+ {formatReais(Math.round(total(limit.incomes)))}</span>
              </div>
            ) : null}
            <div className={CALC_ROW}>
              <span>Contas a pagar</span>
              <span>− {formatReais(Math.round(total(bills)))}</span>
            </div>
            <div className={CALC_ROW}>
              <span>Faturas dos cartões</span>
              <span>− {formatReais(Math.round(total(invoices)))}</span>
            </div>
            {limit.reserved > 0 ? (
              <div className={CALC_ROW}>
                <span>Guardar nas metas</span>
                <span>− {formatReais(Math.round(limit.reserved))}</span>
              </div>
            ) : null}
            <div className="flex justify-between gap-4 border-t border-foreground py-2.5 font-semibold">
              <span>Livre até {formatDay(limit.nextIncome).split(", ").at(-1)}</span>
              <span>{formatReais(Math.round(limit.limit.available))}</span>
            </div>
            <div className={CALC_ROW}>
              <span>Dividido por {String(limit.limit.days)} dias</span>
              <span>
                {formatReais(Math.floor(Math.max(0, limit.limit.available) / limit.limit.days))} por
                dia
              </span>
            </div>
            <p className="mt-1 font-sans text-[13px] text-muted-foreground">
              {limit.limit.negative
                ? "O que está livre não cobre as contas e as metas até a próxima entrada. "
                : ""}
              {limit.fixed
                ? `Você definiu um valor fixo de ${formatMoney(limit.limit.amount)} por dia. `
                : ""}
              {paceText(plan.outlook, limit.nextIncome)}
            </p>
            <button
              type="button"
              onClick={() => {
                setConfiguring(true);
              }}
              className="mt-2 flex h-11 cursor-pointer items-center gap-2 font-sans text-sm font-semibold text-primary"
            >
              <Settings2 className="size-4" />
              Definir um valor fixo por dia
            </button>
          </section>
        ) : null}

        {connected ? null : (
          <>
            <p className="py-2 text-base leading-relaxed">
              Adicione seu banco. Em até 2 minutos eu mostro seu saldo, quanto cabe por dia e onde
              dá para poupar.
            </p>
            <button
              type="button"
              className={PILL}
              onClick={() => {
                setConnecting("extrato");
              }}
            >
              Adicionar banco
            </button>
            <p className="pt-2 text-sm text-muted-foreground">
              Nunca pedimos a senha do seu banco.
            </p>
          </>
        )}

        {connected && shows("conectar") ? (
          <div className={`${CARD} flex items-center gap-3 py-2.5 pr-2.5 pl-3.5`}>
            <span
              aria-hidden="true"
              className="grid size-10 shrink-0 place-items-center rounded-full bg-secondary text-primary"
            >
              <Link2 className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold">Adicione outro arquivo</span>
              <span className="block text-[13px] text-muted-foreground">
                {accountCount === 1 ? "1 conta" : `${String(accountCount)} contas`} e{" "}
                {cardCount === 1 ? "1 cartão" : `${String(cardCount)} cartões`} conectados
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                setConnecting("banco");
              }}
              className="h-11 shrink-0 cursor-pointer rounded-full bg-primary px-4 text-[15px] font-semibold text-primary-foreground"
            >
              Enviar
            </button>
          </div>
        ) : null}

        {connected && shows("dicas") && notes.length > 0 ? (
          <section className="grid gap-1.5">
            <div className="flex h-7 items-center gap-2">
              <SecretaryAvatar code={secretary.code} className="size-6 ring-0" />
              <Caps>Recados {ofSecretary(secretary.code)}</Caps>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {notes.map((note) => (
                <NoteCard key={note.code} note={note} riseGroup={rise?.group ?? "Outros"} />
              ))}
            </div>
          </section>
        ) : null}

        {connected && shows("poupar") && plan.open.length + swapSaving > 0 ? (
          <section className="rounded-card bg-highlight px-4 py-3.5 text-highlight-foreground">
            <div className="flex items-center justify-between gap-3">
              <Caps className="text-highlight-foreground">Para poupar</Caps>
              <Link to="/poupar" className="text-sm font-semibold underline underline-offset-4">
                Ver onde poupar
              </Link>
            </div>
            <p className="mt-0.5 mb-1.5">
              <span className="money text-4xl leading-tight font-bold">
                {formatReais(plan.possible + swapSaving)}
              </span>{" "}
              <span className="font-medium">por mês</span>
            </p>
            {swap !== null && swapSaving > 0 ? (
              <Link
                to="/troca"
                className="flex items-center justify-between gap-3 border-t border-foreground py-2 text-[15px]"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span className="rounded-full bg-foreground px-2 py-0.5 text-xs font-semibold text-primary-foreground">
                    Novo
                  </span>
                  <span className="min-w-0 font-semibold">
                    Trocar empréstimo do {swap.loan.bankName}
                  </span>
                </span>
                <span className="money flex shrink-0 items-center gap-1 font-semibold">
                  {formatReais(swapSaving)}
                  <ChevronRight className="size-4" />
                </span>
              </Link>
            ) : null}
            {plan.open.slice(0, TOP_CUTS).map((cut) => (
              <Link
                key={cut.code}
                to="/corte/$codigo"
                params={{ codigo: cut.code }}
                className="flex justify-between gap-3 border-t border-foreground py-2 text-[15px]"
              >
                <span className="min-w-0 truncate">
                  {cut.name} · {cut.detail.split(" · ").at(0)?.toLowerCase()}
                </span>
                <span className="money shrink-0 font-semibold">{formatReais(cut.saving)}</span>
              </Link>
            ))}
          </section>
        ) : null}

        {connected && swap !== null && swap.stage !== "ofertas" ? (
          <Link to="/troca" className={`${CARD} flex items-center justify-between gap-3 p-4`}>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold">Troca em andamento</span>
              <span className="block text-[13px] text-muted-foreground">
                {swap.loan.bankName} → {swap.chosen.name}
              </span>
            </span>
            <ChevronRight className="size-5 shrink-0" />
          </Link>
        ) : null}

        {connected ? (
          <div className="grid gap-2">
            {shows("cartoes") && cardCount > 0 ? (
              <Link to="/cartoes" className={`${CARD} p-3.5`}>
                <Caps>Faturas</Caps>
                <span className="money mt-1 block text-[22px] leading-tight font-semibold">
                  {formatReais(Math.round(invoiceTotal))}
                </span>
                <span className="mt-1 block text-[13px] text-muted-foreground">
                  {invoiceTotal === 0
                    ? "nenhuma fatura em aberto"
                    : nextDue === null
                      ? "saldo atual dos cartões"
                      : `próxima vence ${formatShortDay(nextDue)}`}
                </span>
                {finance.cards.length > 0 ? (
                  <ul className="mt-2 grid gap-1 text-[13px]">
                    {finance.cards.map((card) => (
                      <li key={card.card.uploadId} className="flex justify-between gap-3">
                        <span className="truncate">{card.card.name}</span>
                        <span className="money shrink-0 font-semibold">
                          {formatMoney(card.invoice)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </Link>
            ) : null}
            {shows("investimentos") && investments.length > 0 ? (
              <Link to="/futuro" search={{ aba: "investimentos" }} className={`${CARD} p-3.5`}>
                <Caps>Investimentos</Caps>
                <span className="money mt-1 block text-[22px] leading-tight font-semibold">
                  {formatReais(Math.round(portfolio))}
                </span>
                <span className="mt-1 block text-[13px] text-muted-foreground">
                  {investments.length === 1
                    ? "1 aplicação"
                    : `${String(investments.length)} aplicações`}
                </span>
              </Link>
            ) : null}
          </div>
        ) : null}
      </main>

      {connected ? <AskBar aboveTabs /> : null}
      <ConnectBanks
        key={search.conectar ?? "fechado"}
        open={search.conectar !== undefined}
        onOpenChange={(open) => {
          setConnecting(open ? (search.conectar ?? "banco") : undefined);
        }}
      />
      <LimitSettings
        open={configuring}
        fixed={limit.fixed}
        amount={limit.limit.amount}
        onOpenChange={setConfiguring}
      />
    </>
  );
}
