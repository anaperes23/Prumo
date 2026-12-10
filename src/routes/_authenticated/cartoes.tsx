import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import type { ReactElement } from "react";

import { AppHeader } from "@/components/prumo/app-header";
import { Badge, BankDot, Empty, Glass, Label, Money } from "@/components/prumo/ui";
import type { BillStatus } from "@/lib/core/cards";
import { futureInstallments } from "@/lib/core/cards";
import { categoryName } from "@/lib/core/categories";
import { monthOf, todayInSaoPaulo } from "@/lib/core/dates";
import { useApp } from "@/lib/data/app-context";
import type { CardView } from "@/lib/data/views";
import { monthName, shortDate, useCards } from "@/lib/data/views";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/cartoes")({
  head: () => ({ meta: [{ title: "Cartões — Prumo" }] }),
  component: Cards,
});

const STATUS_NAME: Readonly<Record<BillStatus, string>> = {
  aberta: "Aberta",
  fechada: "Fechada",
  paga: "Paga",
  atrasada: "Atrasada",
};

function Cards(): ReactElement {
  const app = useApp();
  const cards = useCards();
  const [index, setIndex] = useState(0);
  const card = cards[Math.min(index, cards.length - 1)];

  const billsCents = cards.reduce((sum, entry) => sum + entry.openCents, 0);
  const next = cards
    .flatMap((entry) => (entry.due === null ? [] : [{ due: entry.due, bank: entry.bankName }]))
    .toSorted((a, b) => a.due.localeCompare(b.due))[0];

  return (
    <div className="flex flex-col gap-4">
      <AppHeader />
      <div className="flex flex-col gap-4 px-4">
        {card === undefined ? (
          <Empty
            title="Nenhum cartão"
            text="Os cartões de crédito aparecem aqui quando um banco com cartão estiver conectado."
          />
        ) : (
          <>
            <Glass className="flex items-center justify-between gap-2 py-3.5">
              <div className="flex flex-col gap-0.5">
                <Label>
                  Total em faturas · {cards.length} {cards.length === 1 ? "cartão" : "cartões"}
                </Label>
                <Money
                  cents={billsCents}
                  hidden={app.hidden}
                  className="font-display text-[22px] font-semibold"
                />
              </div>
              {next === undefined ? null : (
                <div className="text-right text-xs text-suave">
                  Próximo vencimento
                  <div className="font-semibold text-foreground">
                    {shortDate(next.due)} · {next.bank}
                  </div>
                </div>
              )}
            </Glass>
            {cards.length > 1 ? (
              <div role="tablist" aria-label="Escolher cartão" className="flex gap-2">
                {cards.map((entry, position) => (
                  <button
                    key={entry.account.id}
                    type="button"
                    role="tab"
                    aria-selected={position === index}
                    onClick={() => {
                      setIndex(position);
                    }}
                    className={cn(
                      "flex h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-full pr-2.5 pl-1.5 text-[13px] font-semibold",
                      position === index
                        ? "border-2 border-lima bg-lima/10"
                        : "border border-white/30",
                    )}
                  >
                    <BankDot name={entry.bankName} logo={entry.bankLogo} color={entry.bankColor} />
                    <span className="truncate">{entry.bankName}</span>
                  </button>
                ))}
              </div>
            ) : null}
            <CardDetail card={card} hidden={app.hidden} />
          </>
        )}
      </div>
    </div>
  );
}

function CardDetail({ card, hidden }: Readonly<{ card: CardView; hidden: boolean }>): ReactElement {
  const month = monthOf(todayInSaoPaulo());
  const future = futureInstallments(
    card.recent.map((tx) => ({
      localDate: tx.local_date,
      amountCents: tx.amount_cents,
      status: tx.status,
      billId: tx.bill_id,
      isCardPayment: tx.is_card_payment,
      installmentNumber: tx.installment_number,
      totalInstallments: tx.total_installments,
    })),
    month,
    3,
  );
  return (
    <>
      <div className="flex flex-col gap-6 rounded-card bg-gradient-to-br from-violeta to-lilas/70 p-5 shadow-soft">
        <div className="flex justify-between text-sm font-semibold">
          <span>{card.bankName}</span>
          <span>{card.account.brand ?? ""}</span>
        </div>
        <div className="font-display tracking-widest">
          ●●●● ●●●● ●●●● {card.account.number_last4 ?? "••••"}
        </div>
        <div className="text-xs text-claro">
          {card.account.owner_name ?? card.account.name ?? ""}
        </div>
      </div>

      <Glass className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <Label>Fatura de {monthName(month).toLowerCase()}</Label>
          <Badge tone="neutro">{STATUS_NAME[card.status]}</Badge>
        </div>
        <Money cents={card.openCents} hidden={hidden} className="text-[28px] font-semibold" />
        <Label>
          Fecha {shortDate(card.closing)} · vence {shortDate(card.due)}
          {card.account.minimum_payment_cents === null ? "" : " · mínimo "}
          {card.account.minimum_payment_cents === null ? null : (
            <Money cents={card.account.minimum_payment_cents} hidden={hidden} />
          )}
        </Label>
        {card.usage === null ? null : (
          <div className="flex flex-col gap-1.5">
            <div className="h-2 rounded-full bg-white/10">
              <div
                className={cn("h-2 rounded-full", card.usage.high ? "bg-coral" : "bg-lima")}
                style={{ width: `${String(card.usage.ratio * 100)}%` }}
              />
            </div>
            <div className="flex justify-between text-xs text-suave">
              <span>
                Limite usado <Money cents={card.usage.usedCents} hidden={hidden} />
              </span>
              <span>
                Disponível <Money cents={card.usage.availableCents} hidden={hidden} />
              </span>
            </div>
            <p className="text-xs text-suave">
              O limite usado inclui parcelas das próximas faturas.
            </p>
          </div>
        )}
      </Glass>

      {future.some((entry) => entry.cents > 0) ? (
        <Glass className="flex flex-col gap-2">
          <Label>Parcelas das próximas faturas</Label>
          {future.map((entry) => (
            <div key={entry.month} className="flex justify-between text-sm">
              <span>{monthName(entry.month)}</span>
              <Money cents={entry.cents} hidden={hidden} />
            </div>
          ))}
        </Glass>
      ) : null}

      {card.closedBills.length === 0 ? null : (
        <Glass className="flex flex-col gap-2">
          <Label>Faturas anteriores</Label>
          {card.closedBills.slice(0, 6).map(({ bill, status }) => (
            <div key={bill.id} className="flex items-center justify-between gap-2 text-sm">
              <span>{monthName(monthOf(bill.due_date))}</span>
              <span className="flex items-center gap-2">
                <Money cents={bill.total_cents} hidden={hidden} />
                <span
                  className={cn(
                    "text-xs",
                    status === "atrasada"
                      ? "text-coral"
                      : status === "paga"
                        ? "text-lima"
                        : "text-suave",
                  )}
                >
                  {STATUS_NAME[status]}
                </span>
              </span>
            </div>
          ))}
        </Glass>
      )}

      <Glass className="flex flex-col gap-3">
        <Label>Compras recentes</Label>
        {card.recent.length === 0 ? (
          <p className="text-sm text-suave">Nenhuma compra recente.</p>
        ) : null}
        {card.recent.slice(0, 10).map((tx) => (
          <div key={tx.id} className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-sm">{tx.merchant_name ?? tx.description}</div>
              <Label>
                {categoryName(tx.category_id)}
                {tx.installment_number !== null && tx.total_installments !== null
                  ? ` · parcela ${String(tx.installment_number)}/${String(tx.total_installments)}`
                  : ` · ${shortDate(tx.local_date)}`}
              </Label>
            </div>
            <Money cents={tx.amount_cents} hidden={hidden} className="text-sm" />
          </div>
        ))}
      </Glass>
    </>
  );
}
