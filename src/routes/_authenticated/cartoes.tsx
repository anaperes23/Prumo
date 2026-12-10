import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import type { ReactElement } from "react";

import { Badge, Empty, Glass, Label, Money } from "@/components/prumo/ui";
import type { TransactionRow } from "@/integrations/supabase/types";
import type { BillStatus, CardTransaction } from "@/lib/core/cards";
import { upcomingBills } from "@/lib/core/cards";
import { categoryName } from "@/lib/core/categories";
import { monthOf, todayInSaoPaulo } from "@/lib/core/dates";
import { useApp } from "@/lib/data/app-context";
import type { CardView } from "@/lib/data/views";
import { cardColor, monthName, shortDate, useCards } from "@/lib/data/views";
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
  const total = cards.reduce((sum, entry) => sum + Math.max(0, entry.billCents), 0);
  const next = cards
    .filter((entry) => entry.due !== null)
    .toSorted((x, y) => (x.due ?? "").localeCompare(y.due ?? ""))[0];

  return (
    <div className="flex flex-col gap-4 px-4">
      {card === undefined ? (
        <Empty
          title="Nenhum cartão"
          text="Os cartões de crédito aparecem aqui quando um banco com cartão estiver conectado."
        />
      ) : (
        <>
          <Glass className="flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <Label>
                Total em faturas · {cards.length} {cards.length === 1 ? "cartão" : "cartões"}
              </Label>
              <Money cents={total} hidden={app.hidden} className="text-[22px] font-semibold" />
            </div>
            {next === undefined ? null : (
              <div className="text-right text-xs text-suave">
                Próximo vencimento
                <div className="font-semibold text-foreground">
                  {shortDate(next.due)} · {next.bankName}
                </div>
              </div>
            )}
          </Glass>
          {cards.length > 1 ? (
            <div
              role="tablist"
              aria-label="Escolher cartão"
              className="no-scrollbar flex gap-2 overflow-x-auto"
            >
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
                    "flex h-11 min-w-0 flex-1 shrink-0 cursor-pointer items-center gap-2 rounded-full pr-3 pl-1.5 text-[13px] font-semibold",
                    position === index
                      ? "border-2 border-lima bg-lima/10"
                      : "border border-white/30",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="grid size-[30px] shrink-0 place-items-center rounded-full text-[11px] font-bold text-white"
                    style={{ background: cardColor(entry) }}
                  >
                    {entry.bankName.slice(0, 2)}
                  </span>
                  <span className="truncate">
                    {entry.bankName} {entry.account.number_last4 ?? ""}
                  </span>
                </button>
              ))}
            </div>
          ) : null}
          <CardDetail
            card={card}
            hidden={app.hidden}
            position={`${String(Math.min(index, cards.length - 1) + 1)} de ${String(cards.length)} ${cards.length === 1 ? "cartão" : "cartões"}`}
          />
        </>
      )}
    </div>
  );
}

function toTx(tx: TransactionRow): CardTransaction {
  return {
    localDate: tx.local_date,
    amountCents: tx.amount_cents,
    status: tx.status,
    billId: tx.bill_id,
    isCardPayment: tx.is_card_payment,
    installmentNumber: tx.installment_number,
    totalInstallments: tx.total_installments,
  };
}

function CardDetail({
  card,
  hidden,
  position,
}: Readonly<{ card: CardView; hidden: boolean; position: string }>): ReactElement {
  const month = monthOf(todayInSaoPaulo());
  const future = upcomingBills(
    card.upcoming.map(toTx),
    card.recent.map(toTx),
    card.openClosing,
    month,
    6,
  );
  const previous = card.closedBills.filter(({ bill }) => bill.due_date !== card.due).slice(0, 6);
  return (
    <>
      <div
        className="flex flex-col gap-6 rounded-card p-5 text-white shadow-soft"
        style={{
          background: `linear-gradient(135deg, ${cardColor(card)} 0%, color-mix(in oklab, ${cardColor(card)} 55%, black) 100%)`,
        }}
      >
        <div className="flex justify-between text-sm font-semibold">
          <span>{card.bankName}</span>
          <span>{card.account.brand ?? ""}</span>
        </div>
        <div className="font-display tracking-widest">
          ●●●● ●●●● ●●●● {card.account.number_last4 ?? "••••"}
        </div>
        <div className="text-xs text-claro">
          {card.account.owner_name ?? card.account.name ?? ""} · {position}
        </div>
      </div>

      <Glass className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <Label>Fatura de {monthName(monthOf(card.due ?? todayInSaoPaulo())).toLowerCase()}</Label>
          <Badge tone="neutro">{STATUS_NAME[card.status]}</Badge>
        </div>
        <Money cents={card.billCents} hidden={hidden} className="text-[28px] font-semibold" />
        <Label>
          Fecha {shortDate(card.closing)} · vence {shortDate(card.due)}
          {card.account.minimum_payment_cents === null ? "" : " · mínimo "}
          {card.account.minimum_payment_cents === null ? null : (
            <Money cents={card.account.minimum_payment_cents} hidden={hidden} />
          )}
        </Label>
        {card.status === "aberta" ? null : (
          <div className="flex justify-between rounded-field bg-black/20 px-3 py-2 text-sm">
            <span className="text-suave">
              Próxima fatura (aberta)
              {card.openDue === null ? "" : ` · vence ${shortDate(card.openDue)}`}
            </span>
            <Money cents={card.openCents} hidden={hidden} />
          </div>
        )}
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

      {previous.length === 0 && !future.some((entry) => entry.cents > 0) ? null : (
        <div className="grid grid-cols-2 items-start gap-3">
          <Glass className="flex flex-col gap-2 p-3.5">
            <Label>Faturas anteriores</Label>
            {previous.length === 0 ? <p className="text-xs text-suave">Nenhuma ainda.</p> : null}
            {previous.map(({ bill, status }) => (
              <div key={bill.id} className="flex items-start justify-between gap-1 text-sm">
                <span>{monthName(monthOf(bill.due_date)).slice(0, 3)}</span>
                <span className="flex flex-col items-end">
                  <Money cents={bill.total_cents} hidden={hidden} className="text-[13px]" />
                  <span
                    className={cn(
                      "text-[11px]",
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
          <Glass className="flex flex-col gap-2 p-3.5">
            <Label>Próximas faturas</Label>
            {future.some((entry) => entry.cents > 0) ? null : (
              <p className="text-xs text-suave">Sem parcelas futuras.</p>
            )}
            {future
              .filter((entry) => entry.cents > 0)
              .map((entry) => (
                <div key={entry.month} className="flex items-start justify-between gap-1 text-sm">
                  <span>{monthName(entry.month).slice(0, 3)}</span>
                  <span className="flex flex-col items-end">
                    <Money cents={entry.cents} hidden={hidden} className="text-[13px]" />
                    <span className="text-[11px] text-suave">Parcelas</span>
                  </span>
                </div>
              ))}
          </Glass>
        </div>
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
