import { ArrowDownLeft } from "lucide-react";
import type { ReactElement } from "react";

import { BankBadge } from "@/components/app/bits";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { findBank } from "@/lib/finance/banks";
import type { Transaction } from "@/lib/finance/transactions";
import { formatDay, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

interface RowProps {
  readonly entry: Transaction;
  readonly onOpen: (entry: Transaction) => void;
}

export function TransactionRow({ entry, onOpen }: RowProps): ReactElement {
  const bank = findBank(entry.bankCode);
  const income = entry.kind === "entrada";
  return (
    <button
      type="button"
      onClick={() => {
        onOpen(entry);
      }}
      className="grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-card px-2 py-2.5 text-left transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-hidden"
    >
      {income ? (
        <span className="grid size-11 place-items-center rounded-card bg-highlight text-foreground">
          <ArrowDownLeft className="size-5" />
        </span>
      ) : null}
      {!income && bank !== undefined ? <BankBadge bank={bank} /> : null}
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">{entry.merchant}</span>
        <span className="block truncate text-xs text-muted-foreground">{entry.description}</span>
        <span className="block truncate text-[11px] text-muted-foreground">
          {entry.time} · {entry.method}
          {entry.installments > 1 ? ` em ${String(entry.installments)}x` : ""}
        </span>
      </span>
      <span className={cn("money text-sm font-semibold", income ? "text-foreground" : "")}>
        {income ? "+ " : "− "}
        {formatMoney(entry.amount)}
      </span>
    </button>
  );
}

function Detail({ label, value }: Readonly<{ label: string; value: string }>): ReactElement {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border py-3 last:border-0">
      <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right text-sm font-medium">{value}</dd>
    </div>
  );
}

interface DrawerProps {
  readonly entry: Transaction | null;
  readonly onClose: () => void;
}

export function TransactionDrawer({ entry, onClose }: DrawerProps): ReactElement {
  const bank = entry === null ? undefined : findBank(entry.bankCode);
  return (
    <Drawer
      open={entry !== null}
      shouldScaleBackground={false}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <DrawerContent className="mx-auto max-w-[460px] rounded-t-card">
        {entry === null ? null : (
          <div className="px-5 pb-8">
            <DrawerHeader className="px-0 text-left">
              <DrawerDescription>
                {entry.kind === "entrada" ? "Você recebeu" : "Você gastou"}
              </DrawerDescription>
              <DrawerTitle className="money text-3xl font-bold">
                {formatMoney(entry.amount)}
              </DrawerTitle>
              <p className="text-base font-semibold">{entry.merchant}</p>
            </DrawerHeader>
            <dl>
              <Detail label="O que foi" value={entry.description} />
              <Detail label="Quando" value={`${formatDay(entry.date)}, às ${entry.time}`} />
              <Detail label="Tipo de gasto" value={entry.category} />
              <Detail
                label="Como pagou"
                value={
                  entry.installments > 1
                    ? `${entry.method}, parcelado em ${String(entry.installments)}x`
                    : entry.method
                }
              />
              <Detail label="Banco" value={bank?.name ?? "—"} />
              <Detail
                label="Repete todo mês"
                value={entry.recurring ? "Sim, é uma conta fixa" : "Não"}
              />
            </dl>
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}
