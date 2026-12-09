import { CalendarClock, ChevronRight, CreditCard, Landmark } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

import { BankBadge, LevelBadge } from "@/components/app/bits";
import { TransactionRow } from "@/components/app/transaction-row";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import type { CardSummary } from "@/lib/finance/analysis";
import type { ConnectedBank } from "@/lib/finance/banks";
import type { Transaction } from "@/lib/finance/transactions";
import { formatMoney, formatShortDay, formatWhole } from "@/lib/format";

const HIDDEN = "R$ ••••••";
const CARD = "mx-5 overflow-hidden rounded-card border border-border bg-card shadow-soft";
const ROW =
  "grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-t border-border px-5 py-3 text-left";

function CardTitle({ icon, children }: Readonly<{ icon: ReactNode; children: ReactNode }>) {
  return (
    <h2 className="flex items-center gap-2 text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
      <span className="text-primary">{icon}</span>
      {children}
    </h2>
  );
}

function money(value: number, hidden: boolean): string {
  return hidden ? HIDDEN : formatMoney(value);
}

interface AccountsCardProps {
  readonly banks: ReadonlyArray<ConnectedBank>;
  readonly hidden: boolean;
}

// The accounts that have a statement sent, each with the balance its newest statement shows.
export function AccountsCard({ banks, hidden }: AccountsCardProps): ReactElement {
  const accounts = banks.filter((bank) => bank.hasAccount);
  const total = accounts.reduce((sum, bank) => sum + bank.balance, 0);
  return (
    <section className={CARD}>
      <div className="p-5">
        <CardTitle icon={<Landmark className="size-4" />}>Contas bancárias</CardTitle>
        <p className="money mt-2 text-[28px] leading-[34px] font-semibold">
          {money(total, hidden)}
        </p>
        {accounts.length === 0 ? (
          <p className="mt-1 text-xs text-muted-foreground">
            Nenhum extrato de conta enviado ainda.
          </p>
        ) : null}
      </div>
      <ul>
        {accounts.map((bank) => (
          <li key={bank.code} className={ROW}>
            <BankBadge bank={bank} />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold">{bank.name}</span>
              <span className="block text-xs text-muted-foreground">
                {bank.balanceDate === null
                  ? "Saldo do extrato"
                  : `Saldo em ${formatShortDay(bank.balanceDate)}`}
              </span>
            </span>
            <span className="money text-sm font-bold">{money(bank.balance, hidden)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface CardsCardProps {
  readonly cards: ReadonlyArray<CardSummary>;
  readonly hidden: boolean;
  readonly onOpen: (card: CardSummary) => void;
}

function cardLine(card: CardSummary): string {
  const digits = card.card.lastDigits === null ? card.bank.name : `•••• ${card.card.lastDigits}`;
  return card.dueDate === null ? digits : `${digits} · vence ${formatShortDay(card.dueDate)}`;
}

// The cards that have an invoice sent, with what each invoice shows.
export function CardsCard({ cards, hidden, onOpen }: CardsCardProps): ReactElement {
  const open = cards.filter((card) => card.open);
  const invoices = open.reduce((sum, card) => sum + card.invoice, 0);
  const limited = open.filter((card) => card.limit !== null);
  const limit = limited.reduce((sum, card) => sum + (card.limit ?? 0), 0);
  const used =
    limit > 0 ? (limited.reduce((sum, card) => sum + card.invoice, 0) / limit) * 100 : 0;
  return (
    <section className={CARD}>
      <div className="p-5">
        <CardTitle icon={<CreditCard className="size-4" />}>Cartões de crédito</CardTitle>
        <p className="money mt-2 text-[28px] leading-[34px] font-semibold">
          {money(invoices, hidden)}
        </p>
        <p className="text-xs text-muted-foreground">
          {cards.length === 0 ? "Nenhuma fatura enviada ainda." : "Soma das faturas abertas"}
        </p>
        {limit > 0 ? (
          <>
            <div className="mt-4 flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
              <span>{formatWhole(used)}% utilizado</span>
              <span className="money">Limite: {money(limit, hidden)}</span>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${String(Math.min(100, used))}%` }}
              />
            </div>
          </>
        ) : null}
      </div>
      <ul>
        {cards.map((card) => (
          <li key={card.bank.code}>
            <button
              type="button"
              onClick={() => {
                onOpen(card);
              }}
              className={`${ROW} cursor-pointer transition-colors hover:bg-muted`}
            >
              <BankBadge bank={card.bank} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{card.card.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {cardLine(card)}
                </span>
              </span>
              <span className="flex items-center gap-1">
                <span className="money text-sm font-bold">{money(card.invoice, hidden)}</span>
                <ChevronRight className="size-4 text-muted-foreground" />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function dueText(days: number): string {
  if (days < 0) {
    return "já venceu";
  }
  if (days === 0) {
    return "vence hoje";
  }
  if (days === 1) {
    return "vence amanhã";
  }
  return `vence em ${String(days)} dias`;
}

interface CardDrawerProps {
  readonly card: CardSummary | null;
  readonly onClose: () => void;
  readonly onOpenEntry: (entry: Transaction) => void;
}

// Everything the newest invoice of a card shows: total, due date, limit and each purchase.
export function CardDrawer({ card, onClose, onOpenEntry }: CardDrawerProps): ReactElement {
  return (
    <Drawer
      open={card !== null}
      shouldScaleBackground={false}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DrawerContent className="mx-auto max-w-[460px] rounded-t-card">
        {card === null ? null : (
          <div className="max-h-[82dvh] overflow-y-auto px-5 pb-8">
            <DrawerHeader className="px-0 text-left">
              <DrawerTitle className="text-xl font-bold">{card.card.name}</DrawerTitle>
              <DrawerDescription>
                {card.bank.name}
                {card.card.lastDigits === null ? "" : ` · final ${card.card.lastDigits}`}
              </DrawerDescription>
            </DrawerHeader>

            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm text-muted-foreground">Fatura enviada</p>
                <p className="money text-[28px] leading-[34px] font-semibold">
                  {formatMoney(card.invoice)}
                </p>
              </div>
              {card.comparison.average > 0 ? <LevelBadge level={card.comparison.level} /> : null}
            </div>
            {card.comparison.average > 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                {card.comparison.level === "dentro"
                  ? `Parecida com a sua média de ${formatMoney(card.comparison.average)} por mês neste cartão.`
                  : `${formatMoney(Math.abs(card.comparison.current - card.comparison.average))} ${card.comparison.level === "acima" ? "a mais" : "a menos"} que a sua média de ${formatMoney(card.comparison.average)} por mês neste cartão.`}
              </p>
            ) : null}

            {card.dueDate === null ? null : (
              <div className="mt-5 rounded-card bg-muted p-3">
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <CalendarClock className="size-3.5" />
                  Vencimento
                </p>
                <p className="mt-1 text-base font-bold">{formatShortDay(card.dueDate)}</p>
                {card.daysToDue === null ? null : (
                  <p className="text-xs text-muted-foreground">{dueText(card.daysToDue)}</p>
                )}
              </div>
            )}

            {card.limit === null || card.usedPercent === null || card.available === null ? null : (
              <div className="mt-5">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className="font-semibold">Limite usado</span>
                  <span className="money text-muted-foreground">
                    {formatMoney(card.invoice)} de {formatMoney(card.limit)}
                  </span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${String(card.usedPercent)}%` }}
                  />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Disponível para compras: {formatMoney(card.available)}
                </p>
              </div>
            )}

            <h3 className="mt-6 mb-2 text-base font-bold">Compras desta fatura</h3>
            {card.purchases.length === 0 ? (
              <p className="rounded-card bg-muted px-4 py-6 text-center text-sm text-muted-foreground">
                Nenhuma compra lida nesta fatura.
              </p>
            ) : (
              <ul className="-mx-2">
                {card.purchases.map((entry) => (
                  <li key={entry.id}>
                    <TransactionRow entry={entry} onOpen={onOpenEntry} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}
