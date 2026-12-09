import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import type { ReactElement, ReactNode } from "react";

import { BackBar, Caps } from "@/components/app/chrome";
import { useAccount, useFinance, useLimit } from "@/hooks/use-finance";
import { profileOptions } from "@/lib/account";
import { formatReais, formatShortDay } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/whatsapp")({
  head: () => ({
    meta: [
      { title: "Prévia do WhatsApp — Prumo" },
      { name: "description", content: "Exemplos das mensagens do Prumo pelo WhatsApp." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Preview,
});

const EXAMPLE_PURCHASE = 300;
const EXAMPLE_NOTE = 62;

function FromPrumo({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  return (
    <p className="mr-10 rounded-card rounded-tl-md border border-border bg-card px-4 py-3 text-base leading-relaxed">
      {children}
    </p>
  );
}

function FromPerson({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  return (
    <p className="ml-auto w-fit rounded-card rounded-tr-md bg-primary px-4 py-2.5 text-base text-primary-foreground">
      {children}
    </p>
  );
}

function Preview() {
  const { userId } = useAccount();
  const { data: profile } = useSuspenseQuery(profileOptions(userId));
  const finance = useFinance();
  const limit = useLimit(finance);
  const perDay = formatReais(Math.round(limit.limit.amount));
  const until = formatShortDay(limit.nextIncome);
  const [invoice] = finance.cards
    .flatMap((card) =>
      card.open && card.invoice > 0 && card.dueDate !== null
        ? [{ bank: card.bank, invoice: card.invoice, dueDate: card.dueDate }]
        : [],
    )
    .toSorted((first, second) => first.dueDate.localeCompare(second.dueDate));
  const free = Math.max(0, limit.limit.available);
  const after = Math.max(0, free - EXAMPLE_PURCHASE);
  const otherDays = Math.max(1, limit.limit.days - 1);
  const consent = profile.whatsapp_consent_at;

  return (
    <>
      <BackBar to="/perfil" label="Perfil" />
      <main className="grid gap-3 px-5">
        <h1 className="text-[26px] leading-tight font-semibold">
          Prévia das mensagens no WhatsApp
        </h1>
        <p className="text-[13px] leading-relaxed text-muted-foreground">
          {consent === null
            ? "Você ainda não ativou as mensagens."
            : `Você aceitou receber as mensagens em ${formatShortDay(consent.slice(0, 10))}.`}{" "}
          O envio pelo WhatsApp ainda não está ativo: estes são exemplos do que vai chegar, com os
          seus números de hoje.
        </p>

        {invoice === undefined ? null : (
          <>
            <Caps className="mt-2">Aviso de vencimento</Caps>
            <FromPrumo>
              Sua fatura {invoice.bank.name} de {formatReais(Math.round(invoice.invoice))} vence em{" "}
              {formatShortDay(invoice.dueDate)}. Ela já está na conta do seu limite. Você segue com{" "}
              {perDay} por dia.
            </FromPrumo>
          </>
        )}

        <Caps className="mt-2">Resposta na conversa</Caps>
        <FromPerson>Posso gastar {String(EXAMPLE_PURCHASE)} no sábado?</FromPerson>
        <FromPrumo>
          {free >= EXAMPLE_PURCHASE
            ? `Cabe. Ficam ${formatReais(Math.round(after))} até ${until}, ${formatReais(Math.round(after / otherDays))} por dia nos outros dias.`
            : `Não cabe sem apertar: faltariam ${formatReais(Math.round(EXAMPLE_PURCHASE - free))} até ${until}.`}
        </FromPrumo>
        <FromPerson>Gastei {String(EXAMPLE_NOTE)} no mercado</FromPerson>
        <FromPrumo>
          Anotado: {formatReais(EXAMPLE_NOTE)} em Mercado. Hoje ainda cabem{" "}
          {formatReais(Math.max(0, Math.round(limit.leftToday - EXAMPLE_NOTE)))}.
        </FromPrumo>

        <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
          Para parar de receber, basta desmarcar o WhatsApp no Perfil.
        </p>
      </main>
    </>
  );
}
