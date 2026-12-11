import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Check,
  CreditCard,
  Search,
  TrendingUp,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { z } from "zod";

import { BackBar, BankBadge, Glass, Label } from "@/components/prumo/ui";
import { supabase } from "@/integrations/supabase/client";
import type { TransactionRow } from "@/integrations/supabase/types";
import type { BankBrand } from "@/lib/core/banks";
import { categoryName } from "@/lib/core/categories";
import { addDays, todayInSaoPaulo } from "@/lib/core/dates";
import { inflowGroup, outflowCents, outflowGroup, toFlowTransaction } from "@/lib/core/flows";
import { formatCents } from "@/lib/core/money";
import { useApp, useOwners } from "@/lib/data/app-context";
import {
  accountsOptions,
  itemsOptions,
  remindersOptions,
  transactionsOptions,
} from "@/lib/data/queries";
import { accountBank, shortDate } from "@/lib/data/views";
import { cn } from "@/lib/utils";

const FILTERS = [
  { id: "todas", label: "Todas" },
  { id: "entrada", label: "Entradas" },
  { id: "saida", label: "Saídas" },
  { id: "pagamento", label: "Pagamentos" },
  { id: "investimento", label: "Investimentos" },
] as const;
type Filter = (typeof FILTERS)[number]["id"];

const searchSchema = z.object({
  filtro: z.enum(["todas", "entrada", "saida", "pagamento", "investimento"]).optional(),
});
type SearchParams = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/_authenticated/atividades")({
  validateSearch: (search): SearchParams => {
    const parsed = searchSchema.safeParse(search);
    return parsed.success ? parsed.data : {};
  },
  head: () => ({ meta: [{ title: "Atividades — Prumo" }] }),
  component: Activities,
});

const DAYS_BACK = 60;

interface Activity {
  readonly tx: TransactionRow;
  readonly kind: Exclude<Filter, "todas">;
  readonly cents: number;
  readonly bank: string;
  readonly brand: BankBrand | null;
}

function kindOf(tx: TransactionRow, types: ReadonlyMap<string, string>): Activity["kind"] | null {
  if (tx.is_card_payment || tx.category_id === "pagamento_fatura") {
    return "pagamento";
  }
  if (tx.category_id === "investimentos") {
    return "investimento";
  }
  const flow = toFlowTransaction(tx, types);
  if (inflowGroup(flow) !== null) {
    return "entrada";
  }
  // Compra no cartão aparece como saída na lista, no dia da compra.
  if (flow.accountType === "CREDIT" && tx.amount_cents > 0) {
    return "saida";
  }
  return outflowGroup(flow) === null ? null : "saida";
}

function dayTitle(date: string, today: string): string {
  if (date === today) {
    return "Hoje";
  }
  if (date === addDays(today, -1)) {
    return "Ontem";
  }
  return shortDate(date);
}

function plain(text: string): string {
  return text.normalize("NFD").replaceAll(/[̀-ͯ]/gu, "").toLowerCase();
}

const ICONS = {
  entrada: ArrowDownLeft,
  saida: ArrowUpRight,
  pagamento: CreditCard,
  investimento: TrendingUp,
} as const;

function Activities(): ReactElement {
  const app = useApp();
  const queryClient = useQueryClient();
  const today = todayInSaoPaulo();
  const { filtro = "todas" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [text, setText] = useState("");
  const owners = useOwners("gastos");
  const { data: items } = useSuspenseQuery(itemsOptions(owners));
  const { data: accounts } = useSuspenseQuery(accountsOptions(owners));
  const { data: rows } = useSuspenseQuery(
    transactionsOptions({
      owners,
      fromDate: addDays(today, -DAYS_BACK),
      toDate: null,
      accountIds: null,
      categoryId: null,
    }),
  );
  const { data: reminders } = useSuspenseQuery(remindersOptions(app.userId));

  // Abrir a tela marca os avisos como lidos (apaga o ponto do sininho).
  useEffect(() => {
    void supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", app.userId)
      .is("read_at", null)
      .then(() => queryClient.invalidateQueries({ queryKey: ["unread", app.userId] }));
  }, [app.userId, queryClient]);

  const types = new Map(accounts.map((account) => [account.id, account.type]));
  // Nome do banco de cada conta (Inter, Itaú…), nunca o do conector (ex.: MeuPluggy).
  const brandOf = new Map(
    accounts.map((account) => [account.id, accountBank(account, accounts, items)]),
  );
  const bankOf = new Map(
    accounts.map((account) => [
      account.id,
      accountBank(account, accounts, items)?.name ?? account.name ?? "Banco",
    ]),
  );
  const activities: Array<Activity> = rows.flatMap((tx) => {
    const kind = kindOf(tx, types);
    // Parcelas futuras que o banco já manda ficam de fora até chegar o dia delas.
    if (kind === null || tx.local_date > today) {
      return [];
    }
    const flow = toFlowTransaction(tx, types);
    const cents =
      kind === "entrada"
        ? tx.amount_cents
        : kind === "saida"
          ? -(flow.accountType === "CREDIT" ? tx.amount_cents : outflowCents(flow))
          : flow.accountType === "BANK"
            ? tx.amount_cents
            : -Math.abs(tx.amount_cents);
    const bank = tx.account_id === null ? "Anotação" : (bankOf.get(tx.account_id) ?? "Banco");
    const brand = tx.account_id === null ? null : (brandOf.get(tx.account_id) ?? null);
    return [{ tx, kind, cents, bank, brand }];
  });
  const query = plain(text.trim());
  const shown = activities.filter(
    (activity) =>
      (filtro === "todas" || activity.kind === filtro) &&
      (query === "" ||
        plain(
          `${activity.tx.merchant_name ?? ""} ${activity.tx.description} ${categoryName(activity.tx.category_id)} ${activity.bank} ${formatCents(Math.abs(activity.cents))}`,
        ).includes(query)),
  );
  const days = Array.from(new Set(shown.map((activity) => activity.tx.local_date)));

  async function done(id: string): Promise<void> {
    await supabase.from("reminders").update({ done_at: new Date().toISOString() }).eq("id", id);
    await queryClient.invalidateQueries({ queryKey: ["reminders", app.userId] });
  }

  return (
    <div className="flex flex-col gap-3 px-4">
      <BackBar title="Atividades" to="/inicio" />
      <div className="relative">
        <label htmlFor="busca" className="sr-only">
          Buscar nas atividades
        </label>
        <Search className="pointer-events-none absolute top-3 left-4 size-[18px] text-suave" />
        <input
          id="busca"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
          }}
          placeholder="Buscar por nome, valor ou banco"
          className="h-11 w-full rounded-full border border-vidro-borda bg-black/20 pr-4 pl-11 text-sm placeholder:text-suave"
        />
      </div>
      <div role="group" aria-label="Filtros" className="no-scrollbar flex gap-2 overflow-x-auto">
        {FILTERS.map((filter) => (
          <button
            key={filter.id}
            type="button"
            aria-pressed={filter.id === filtro}
            onClick={() => {
              void navigate({ search: { filtro: filter.id }, replace: true });
            }}
            className={cn(
              "h-[38px] shrink-0 cursor-pointer rounded-full px-3.5 text-[13px] font-semibold",
              filter.id === filtro ? "bg-lima text-tinta" : "border border-white/30",
            )}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {reminders.length === 0 || filtro !== "todas" ? null : (
        <Glass className="flex flex-col gap-2">
          <Label>Lembretes</Label>
          {reminders.slice(0, 5).map((reminder) => (
            <div key={reminder.id} className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-lima/15 text-lima">
                <Bell className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{reminder.title}</div>
                <Label>
                  {reminder.monthly_day === null
                    ? `${dayTitle(reminder.due_date, today)} · ${reminder.due_time.slice(0, 5)}`
                    : `Todo dia ${String(reminder.monthly_day)} · ${reminder.due_time.slice(0, 5)}`}
                </Label>
              </div>
              <button
                type="button"
                aria-label={`Marcar "${reminder.title}" como feito`}
                onClick={() => {
                  void done(reminder.id);
                }}
                className="grid size-11 cursor-pointer place-items-center rounded-full border border-white/30"
              >
                <Check className="size-4" />
              </button>
            </div>
          ))}
        </Glass>
      )}

      {days.length === 0 ? (
        <p className="px-2 py-10 text-center text-sm text-suave">
          Nenhuma atividade com esse filtro.
        </p>
      ) : null}
      {days.map((day) => (
        <section key={day} className="flex flex-col gap-1.5">
          <h2 className="px-1 pt-2 font-display text-[15px] font-semibold">
            {dayTitle(day, today)}
          </h2>
          <Glass className="flex flex-col px-3.5 py-0.5">
            {shown.flatMap((activity) => {
              if (activity.tx.local_date !== day) {
                return [];
              }
              const Icon = ICONS[activity.kind];
              return (
                <div
                  key={activity.tx.id}
                  className="flex items-center gap-3 border-b border-white/10 py-3 last:border-b-0"
                >
                  <span className="relative grid size-[42px] shrink-0 place-items-center rounded-full bg-white/10">
                    <Icon className="size-[18px]" />
                    {activity.brand === null ? null : (
                      <span className="absolute -right-1 -bottom-1">
                        <BankBadge bank={activity.brand} name={activity.bank} size="xs" ring />
                      </span>
                    )}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <div className="truncate text-sm font-semibold">
                      {activity.tx.merchant_name ?? activity.tx.description}
                    </div>
                    <div className="truncate text-xs text-suave">
                      {categoryName(activity.tx.category_id)} · {activity.bank}
                    </div>
                  </div>
                  <div
                    className={cn(
                      "font-display text-sm font-semibold whitespace-nowrap",
                      activity.cents >= 0 ? "text-lima" : "text-coral",
                    )}
                  >
                    {app.hidden
                      ? "R$ •••"
                      : `${activity.cents >= 0 ? "+" : "−"}${formatCents(Math.abs(activity.cents))}`}
                  </div>
                </div>
              );
            })}
          </Glass>
        </section>
      ))}
    </div>
  );
}
