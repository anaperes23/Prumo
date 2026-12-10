import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import type { ReactElement } from "react";

import { BackBar, Empty, Glass, Label, Money } from "@/components/prumo/ui";
import type { TransactionRow } from "@/integrations/supabase/types";
import { CATEGORIES, categoryName } from "@/lib/core/categories";
import { addMonths, todayInSaoPaulo } from "@/lib/core/dates";
import { useApp, useOwners } from "@/lib/data/app-context";
import { transactionsOptions } from "@/lib/data/queries";
import { recategorize } from "@/lib/data/transactions.functions";
import { currentMonth, monthYear, shortDate } from "@/lib/data/views";

const searchSchema = z.object({
  mes: z
    .string()
    .regex(/^\d{4}-\d{2}$/u)
    .optional(),
});
type Search = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/_authenticated/gastos_/$categoria")({
  validateSearch: (search): Search => {
    const parsed = searchSchema.safeParse(search);
    return parsed.success ? parsed.data : {};
  },
  head: () => ({ meta: [{ title: "Categoria — Prumo" }] }),
  component: CategoryDetail,
});

function lastDay(month: string): string {
  return `${addMonths(month, 1)}-01` > todayInSaoPaulo()
    ? todayInSaoPaulo()
    : new Date(Date.parse(`${addMonths(month, 1)}-01T00:00:00Z`) - 86_400_000)
        .toISOString()
        .slice(0, 10);
}

function CategoryDetail(): ReactElement {
  const app = useApp();
  const { categoria } = Route.useParams();
  const { mes = currentMonth() } = Route.useSearch();
  const owners = useOwners("gastos");
  const { data } = useSuspenseQuery(
    transactionsOptions({
      owners,
      fromDate: `${mes}-01`,
      toDate: lastDay(mes),
      accountIds: null,
      categoryId: categoria,
    }),
  );
  const today = todayInSaoPaulo();
  const shown = data.filter((tx) => !tx.is_card_payment && tx.local_date <= today);

  return (
    <div className="flex flex-col">
      <BackBar title={categoryName(categoria)} to="/gastos" />
      <div className="flex flex-col gap-3 px-4">
        <Label className="px-1">{monthYear(mes)}</Label>
        {shown.length === 0 ? (
          <Empty title="Nada por aqui" text="Nenhuma transação nesta categoria no mês escolhido." />
        ) : (
          shown.map((tx) => (
            <TransactionItem
              key={tx.id}
              tx={tx}
              hidden={app.hidden}
              mine={tx.user_id === app.userId}
            />
          ))
        )}
      </div>
    </div>
  );
}

function TransactionItem({
  tx,
  hidden,
  mine,
}: Readonly<{ tx: TransactionRow; hidden: boolean; mine: boolean }>): ReactElement {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState(tx.category_id);
  const [always, setAlways] = useState(false);
  const [saving, setSaving] = useState(false);
  const installment =
    tx.installment_number !== null && tx.total_installments !== null
      ? ` · parcela ${String(tx.installment_number)}/${String(tx.total_installments)}`
      : "";

  async function save(): Promise<void> {
    setSaving(true);
    await recategorize({ data: { transactionId: tx.id, categoryId: category, always } });
    await queryClient.invalidateQueries();
    setSaving(false);
    setOpen(false);
  }

  return (
    <Glass className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{tx.merchant_name ?? tx.description}</div>
          <Label>
            {shortDate(tx.local_date)}
            {installment}
          </Label>
        </div>
        <Money cents={Math.abs(tx.amount_cents)} hidden={hidden} className="text-sm" />
      </div>
      {mine ? (
        open ? (
          <div className="flex flex-col gap-2">
            <label htmlFor={`cat-${tx.id}`} className="text-xs text-suave">
              Categoria
            </label>
            <select
              id={`cat-${tx.id}`}
              value={category}
              onChange={(event) => {
                setCategory(event.target.value);
              }}
              className="h-11 rounded-field border border-input bg-tinta px-3 text-sm"
            >
              {CATEGORIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-xs text-claro">
              <input
                type="checkbox"
                className="size-4 accent-lima"
                checked={always}
                onChange={(event) => {
                  setAlways(event.target.checked);
                }}
              />
              Sempre usar esta categoria para esta loja
            </label>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                void save();
              }}
              className="h-11 cursor-pointer rounded-full bg-lima text-sm font-semibold text-tinta disabled:opacity-40"
            >
              {saving ? "Salvando…" : "Salvar"}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setOpen(true);
            }}
            className="w-fit cursor-pointer text-xs text-lima"
          >
            Trocar categoria
          </button>
        )
      ) : null}
    </Glass>
  );
}
