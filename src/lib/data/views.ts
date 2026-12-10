// Montagem dos números de cada tela a partir das linhas do banco e das regras puras de src/lib/core.
import { useSuspenseQuery } from "@tanstack/react-query";

import type {
  AccountRow,
  BillRow,
  InvestmentRow,
  ItemRow,
  TransactionRow,
} from "@/integrations/supabase/types";
import type { Bill, BillStatus, CardTransaction, LimitUsage } from "@/lib/core/cards";
import { billStatus, limitUsage, nextDates, openBillCents } from "@/lib/core/cards";
import type { ActivityInput } from "@/lib/core/activity";
import { categoryName } from "@/lib/core/categories";
import { addDays, addMonths, monthOf, todayInSaoPaulo } from "@/lib/core/dates";
import type { FlowTransaction, MonthFlow } from "@/lib/core/flows";
import { monthFlow } from "@/lib/core/flows";
import type { ClassTotal, DailyPoint, PeriodChange, Period } from "@/lib/core/investments";
import { changeForPeriod, groupByClass } from "@/lib/core/investments";
import { countsInTotals } from "@/lib/core/items";
import type { MonthSummary } from "@/lib/core/spending";
import { summarizeMonth } from "@/lib/core/spending";
import { useOwners } from "@/lib/data/app-context";
import {
  accountsOptions,
  billsOptions,
  investmentsOptions,
  itemsOptions,
  portfolioOptions,
  spendOptions,
  transactionsOptions,
} from "@/lib/data/queries";

export const CATEGORY_COLORS = [
  "bg-cat-1",
  "bg-cat-2",
  "bg-cat-3",
  "bg-cat-4",
  "bg-cat-5",
  "bg-cat-6",
  "bg-cat-7",
  "bg-cat-8",
] as const;

export function categoryColor(index: number): string {
  return CATEGORY_COLORS[index % CATEGORY_COLORS.length] ?? "bg-cat-8";
}

export function blockedItemIds(items: ReadonlyArray<ItemRow>): ReadonlySet<string> {
  return new Set(
    items.flatMap((item) =>
      countsInTotals({
        status: item.status,
        identityMatch: item.identity_match,
        consentExpiresAt: item.consent_expires_at,
      })
        ? []
        : [item.id],
    ),
  );
}

export interface BalancesView {
  readonly items: ReadonlyArray<ItemRow>;
  readonly accounts: ReadonlyArray<AccountRow>;
  readonly totalCents: number;
  readonly counted: number;
  readonly banks: number;
  readonly lastUpdate: string | null;
}

export function useBalances(): BalancesView {
  const owners = useOwners("saldos");
  const { data: items } = useSuspenseQuery(itemsOptions(owners));
  const { data: accounts } = useSuspenseQuery(accountsOptions(owners));
  const blocked = blockedItemIds(items);
  const bank = accounts.filter(
    (account) => account.type === "BANK" && !blocked.has(account.item_id),
  );
  const updates = items
    .flatMap((item) => (item.last_updated_at === null ? [] : [item.last_updated_at]))
    .toSorted();
  return {
    items,
    accounts,
    totalCents: bank.reduce((sum, account) => sum + (account.balance_cents ?? 0), 0),
    counted: bank.length,
    banks: new Set(bank.map((account) => account.item_id)).size,
    lastUpdate: updates.at(-1) ?? null,
  };
}

export function useMonthSpending(month: string): MonthSummary {
  const owners = useOwners("gastos");
  const from = `${addMonthsKey(month, -1)}-01`;
  const { data } = useSuspenseQuery(spendOptions(owners, from));
  const rows = data.map((row) => ({
    date: row.date,
    categoryId: row.category_id,
    amountCents: row.amount_cents,
  }));
  return summarizeMonth(rows, month, todayInSaoPaulo());
}

function addMonthsKey(month: string, delta: number): string {
  const [year, m] = month.split("-").map(Number);
  const index = (year ?? 1970) * 12 + ((m ?? 1) - 1) + delta;
  return `${String(Math.floor(index / 12))}-${String((index % 12) + 1).padStart(2, "0")}`;
}

export interface CardView {
  readonly account: AccountRow;
  readonly bankName: string;
  readonly bankLogo: string | null;
  readonly bankColor: string | null;
  readonly openCents: number;
  readonly closing: string | null;
  readonly due: string | null;
  readonly status: BillStatus;
  readonly usage: LimitUsage | null;
  readonly closedBills: ReadonlyArray<{ readonly bill: BillRow; readonly status: BillStatus }>;
  readonly recent: ReadonlyArray<TransactionRow>;
}

function toCardTx(tx: TransactionRow): CardTransaction {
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

function toBill(bill: BillRow): Bill {
  return {
    id: bill.id,
    dueDate: bill.due_date,
    closingDate: bill.closing_date,
    totalCents: bill.total_cents,
  };
}

export function useCards(): ReadonlyArray<CardView> {
  const owners = useOwners("cartoes");
  const today = todayInSaoPaulo();
  const { data: items } = useSuspenseQuery(itemsOptions(owners));
  const { data: accounts } = useSuspenseQuery(accountsOptions(owners));
  const { data: bills } = useSuspenseQuery(billsOptions(owners));
  const blocked = blockedItemIds(items);
  const cards = accounts.filter(
    (account) => account.type === "CREDIT" && !blocked.has(account.item_id),
  );
  const transactionOwners = useOwners("gastos");
  const { data: transactions } = useSuspenseQuery(
    transactionsOptions({
      owners: transactionOwners.length > 0 ? owners : [],
      fromDate: addDays(today, -120),
      toDate: null,
      accountIds: cards.map((card) => card.id),
      categoryId: null,
    }),
  );
  return cards.map((account) => {
    const own = transactions.filter((tx) => tx.account_id === account.id);
    const cardTx = own.map((tx) => toCardTx(tx));
    const cardBills = bills
      .filter((bill) => bill.account_id === account.id)
      .map((bill) => toBill(bill));
    const dates = nextDates(cardBills, today, account.due_date);
    const fromTx = openBillCents(cardTx, cardBills, today);
    const openCents = own.length > 0 ? fromTx : (account.balance_cents ?? 0);
    const closed = bills
      .filter((bill) => bill.account_id === account.id)
      .map((bill) => ({ bill, status: billStatus(toBill(bill), cardTx, today) }))
      .filter((entry) => entry.status !== "aberta");
    const item = items.find((entry) => entry.id === account.item_id);
    return {
      account,
      bankName: item?.connector_name ?? "Banco",
      bankLogo: item?.connector_logo ?? null,
      bankColor: item?.connector_color ?? null,
      openCents,
      closing: dates.closing,
      due: dates.due,
      status: "aberta",
      usage: limitUsage(account.credit_limit_cents, null, account.available_limit_cents),
      closedBills: closed,
      recent: own.filter((tx) => !tx.is_card_payment).slice(0, 20),
    };
  });
}

export interface PortfolioView {
  readonly totalCents: number;
  readonly points: ReadonlyArray<DailyPoint>;
  readonly change: (period: Period) => PeriodChange;
}

export function usePortfolio(): PortfolioView & {
  readonly investments: ReturnType<typeof useInvestmentRows>;
} {
  const owners = useOwners("investimentos");
  const today = todayInSaoPaulo();
  const investments = useInvestmentRows(owners);
  const { data: snapshots } = useSuspenseQuery(portfolioOptions(owners, addDays(today, -370)));
  const byDate = new Map<string, DailyPoint>();
  for (const snap of snapshots) {
    const seen = byDate.get(snap.date);
    byDate.set(snap.date, {
      date: snap.date,
      grossCents: (seen?.grossCents ?? 0) + snap.gross_cents,
      flowsCents: (seen?.flowsCents ?? 0) + snap.flows_cents,
    });
  }
  const points = Array.from(byDate.values()).toSorted((a, b) => a.date.localeCompare(b.date));
  const totalCents = investments.reduce((sum, inv) => sum + inv.gross_cents, 0);
  return {
    totalCents,
    points,
    change: (period) => changeForPeriod(points, totalCents, today, period),
    investments,
  };
}

function useInvestmentRows(owners: ReadonlyArray<string>): Array<InvestmentRow> {
  const { data: items } = useSuspenseQuery(itemsOptions(owners));
  const { data } = useSuspenseQuery(investmentsOptions(owners));
  const blocked = blockedItemIds(items);
  return data.filter((inv) => !blocked.has(inv.item_id));
}

export function currentMonth(): string {
  return monthOf(todayInSaoPaulo());
}

const SHORT = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "UTC",
});
const MONTH_NAME = new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" });
const MONTH_YEAR = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const TIME = new Intl.DateTimeFormat("pt-BR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});

export function shortDate(iso: string | null): string {
  return iso === null ? "—" : SHORT.format(new Date(`${iso.slice(0, 10)}T12:00:00Z`));
}

export function monthName(month: string): string {
  const name = MONTH_NAME.format(new Date(`${month}-15T12:00:00Z`));
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function monthYear(month: string): string {
  const name = MONTH_YEAR.format(new Date(`${month}-15T12:00:00Z`));
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function updatedLabel(instant: string | null): string {
  if (instant === null) {
    return "Ainda sem atualização";
  }
  const day =
    todayInSaoPaulo(new Date(instant)) === todayInSaoPaulo()
      ? "hoje"
      : `em ${shortDate(todayInSaoPaulo(new Date(instant)))}`;
  return `Atualizado ${day} às ${TIME.format(new Date(instant))}`;
}

function toFlowTx(tx: TransactionRow, accountType: string | null): FlowTransaction {
  return {
    accountType,
    amountCents: tx.amount_cents,
    categoryId: tx.category_id,
    pluggyCategory: tx.pluggy_category,
    description: tx.description,
    paymentMethod: tx.payment_method,
    installmentNumber: tx.installment_number,
    isInternalTransfer: tx.is_internal_transfer,
    isCardPayment: tx.is_card_payment,
    isManual: tx.is_manual,
    status: tx.status,
  };
}

// Entradas e saídas do mês por tipo (Início e Saídas). Bancos fora do total (CPF diferente) não entram.
export function useMonthFlow(month: string): MonthFlow {
  const owners = useOwners("gastos");
  const { data: items } = useSuspenseQuery(itemsOptions(owners));
  const { data: accounts } = useSuspenseQuery(accountsOptions(owners));
  const { data: transactions } = useSuspenseQuery(
    transactionsOptions({
      owners,
      fromDate: `${month}-01`,
      toDate: addDays(`${addMonths(month, 1)}-01`, -1),
      accountIds: null,
      categoryId: null,
    }),
  );
  const blocked = blockedItemIds(items);
  const typeOf = new Map(accounts.map((account) => [account.id, account.type]));
  const usable = transactions.filter((tx) => tx.item_id === null || !blocked.has(tx.item_id));
  return monthFlow(
    usable.map((tx) =>
      toFlowTx(tx, tx.account_id === null ? null : (typeOf.get(tx.account_id) ?? null)),
    ),
    categoryName,
  );
}

export interface Activity extends ActivityInput {
  readonly id: string;
  readonly date: string;
}

// Todas as movimentações dos últimos 90 dias, da mais nova para a mais antiga.
export function useActivities(): ReadonlyArray<Activity> {
  const owners = useOwners("gastos");
  const { data: items } = useSuspenseQuery(itemsOptions(owners));
  const { data: accounts } = useSuspenseQuery(accountsOptions(owners));
  const { data: transactions } = useSuspenseQuery(
    transactionsOptions({
      owners,
      fromDate: addDays(todayInSaoPaulo(), -90),
      toDate: null,
      accountIds: null,
      categoryId: null,
    }),
  );
  const blocked = blockedItemIds(items);
  const account = new Map(accounts.map((entry) => [entry.id, entry]));
  const bank = new Map(items.map((item) => [item.id, item.connector_name ?? "Banco"]));
  return transactions
    .filter((tx) => tx.item_id === null || !blocked.has(tx.item_id))
    .map((tx) => ({
      id: tx.id,
      date: tx.local_date,
      accountType: tx.account_id === null ? null : (account.get(tx.account_id)?.type ?? null),
      amountCents: tx.amount_cents,
      categoryId: tx.category_id,
      isCardPayment: tx.is_card_payment,
      description: tx.description,
      merchantName: tx.merchant_name,
      bankName: tx.item_id === null ? "Anotado no Prumo" : (bank.get(tx.item_id) ?? "Banco"),
    }));
}

export function useInvestmentClasses(): ReadonlyArray<ClassTotal<InvestmentRow>> {
  const owners = useOwners("investimentos");
  return groupByClass(useInvestmentRows(owners));
}
