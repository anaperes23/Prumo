// Montagem dos números de cada tela a partir das linhas do banco e das regras puras de src/lib/core.
import { useSuspenseQuery } from "@tanstack/react-query";

import type {
  AccountRow,
  BillRow,
  InvestmentRow,
  ItemRow,
  TransactionRow,
} from "@/integrations/supabase/types";
import type { BankBrand } from "@/lib/core/banks";
import { bankFromText, bankOfAccount } from "@/lib/core/banks";
import type { Bill, BillStatus, CardTransaction, LimitUsage } from "@/lib/core/cards";
import {
  billStatus,
  currentBill,
  expectedInstallmentsCents,
  limitUsage,
  nextDates,
  openBillCents,
  withClosingDates,
} from "@/lib/core/cards";
import { addDays, monthOf, todayInSaoPaulo } from "@/lib/core/dates";
import type { CategoryId } from "@/lib/core/categories";
import type { MonthFlows, OutflowGroupId } from "@/lib/core/flows";
import {
  outflowCents,
  outflowChild,
  outflowGroup,
  spendingCategory,
  spendingCents,
  summarizeFlows,
  toFlowTransaction,
} from "@/lib/core/flows";
import type {
  DailyPoint,
  DailyResult,
  InvestmentCategoryId,
  PeriodChange,
  Period,
} from "@/lib/core/investments";
import {
  changeForPeriod,
  dailyResults,
  INVESTMENT_CATEGORIES,
  investmentCategory,
} from "@/lib/core/investments";
import { countsInTotals } from "@/lib/core/items";
import type { MonthSummary } from "@/lib/core/spending";
import { summarizeMonth } from "@/lib/core/spending";
import { useOwners } from "@/lib/data/app-context";
import {
  accountsOptions,
  billsOptions,
  cardCreditsOptions,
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

// Banco de uma conta: pelo conector, pela conta corrente do mesmo item ou pelo nome da conta.
export function accountBank(
  account: AccountRow,
  accounts: ReadonlyArray<AccountRow>,
  items: ReadonlyArray<ItemRow>,
): BankBrand | null {
  const same = accounts
    .filter((other) => other.item_id === account.item_id)
    .toSorted((a, b) => (a.type === "BANK" ? 0 : 1) - (b.type === "BANK" ? 0 : 1))
    .map((other) => other.name);
  const item = items.find((entry) => entry.id === account.item_id);
  // Cartão com marca própria no nome (ex.: Magalu) fica com a cor dele; senão, a do banco.
  const own = account.type === "CREDIT" ? bankFromText(account.name) : null;
  return own ?? bankOfAccount(account, same, item?.connector_name ?? null);
}

// Banco de um item conectado (todas as contas de um item são do mesmo banco).
export function itemBank(item: ItemRow, accounts: ReadonlyArray<AccountRow>): BankBrand | null {
  const own = accounts.find((account) => account.item_id === item.id);
  return own === undefined
    ? bankOfAccount({ name: null, item_id: item.id }, [], item.connector_name)
    : accountBank(own, accounts, [item]);
}

function uniqueBrands(brands: ReadonlyArray<BankBrand | null>): ReadonlyArray<BankBrand> {
  const seen = new Map<string, BankBrand>();
  for (const brand of brands) {
    if (brand !== null && !seen.has(brand.id)) {
      seen.set(brand.id, brand);
    }
  }
  return Array.from(seen.values());
}

export interface BalancesView {
  readonly items: ReadonlyArray<ItemRow>;
  readonly accounts: ReadonlyArray<AccountRow>;
  readonly totalCents: number;
  readonly counted: number;
  readonly banks: number;
  readonly lastUpdate: string | null;
  // Bancos das contas somadas, sem repetir (as bolinhas do quadro de saldo).
  readonly bankBrands: ReadonlyArray<BankBrand>;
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
    bankBrands: uniqueBrands(bank.map((account) => accountBank(account, accounts, items))),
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
  // Cor do banco que a Pluggy manda (sem #), quando manda.
  readonly color: string | null;
  // Banco do cartão (cor e sigla da marca), quando reconhecido.
  readonly bank: BankBrand | null;
  // Fatura aberta (a próxima, que ainda recebe compras).
  readonly openCents: number;
  // Parcelas que o banco ainda vai lançar na fatura aberta (já somadas em openCents).
  readonly expectedCents: number;
  // O que o banco já lançou na fatura aberta (openCents sem a previsão de parcelas).
  readonly postedCents: number;
  // Dia do lançamento mais recente que chegou do banco (até hoje).
  readonly lastTxDate: string | null;
  readonly openDue: string | null;
  readonly openClosing: string | null;
  // Fatura a pagar agora: a fechada que ainda vai vencer, ou a aberta quando não há fechada.
  readonly billCents: number;
  readonly closing: string | null;
  readonly due: string | null;
  readonly status: BillStatus;
  readonly usage: LimitUsage | null;
  readonly closedBills: ReadonlyArray<{ readonly bill: BillRow; readonly status: BillStatus }>;
  // Compras até hoje (a lista "Compras recentes").
  readonly recent: ReadonlyArray<TransactionRow>;
  // Todas as compras que chegaram nos últimos meses (o "Ver mais" da lista).
  readonly purchases: ReadonlyArray<TransactionRow>;
  // Parcelas com data futura, que o banco já manda: entram nas próximas faturas.
  readonly upcoming: ReadonlyArray<TransactionRow>;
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
    description: tx.description,
  };
}

function toBill(bill: BillRow): Bill {
  return {
    id: bill.id,
    dueDate: bill.due_date,
    closingDate: bill.closing_date,
    totalCents: bill.total_cents,
    paid: bill.paid,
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
  const { data: credits } = useSuspenseQuery(
    cardCreditsOptions(
      transactionOwners.length > 0 ? owners : [],
      cards.map((card) => card.id),
      addDays(today, -420),
    ),
  );
  return cards.map((account) => {
    const own = transactions.filter((tx) => tx.account_id === account.id);
    const payments = credits.filter((tx) => tx.account_id === account.id).map((tx) => toCardTx(tx));
    const cardTx = own.map((tx) => toCardTx(tx));
    const cardBills = withClosingDates(
      bills.filter((bill) => bill.account_id === account.id).map((bill) => toBill(bill)),
      cardTx,
    );
    const dates = nextDates(cardBills, today, account.due_date);
    const fromTx = openBillCents(cardTx, cardBills, today, dates.closing);
    const expectedCents = own.length > 0 ? expectedInstallmentsCents(cardTx, cardBills, today) : 0;
    const openCents = own.length > 0 ? fromTx + expectedCents : (account.balance_cents ?? 0);
    const closed = bills
      .filter((bill) => bill.account_id === account.id)
      .map((bill) => ({
        bill,
        status: billStatus(
          cardBills.find((entry) => entry.id === bill.id) ?? toBill(bill),
          payments,
          today,
        ),
      }))
      .filter((entry) => entry.status !== "aberta");
    const item = items.find((entry) => entry.id === account.item_id);
    const shown = currentBill(cardBills, payments, today, {
      cents: openCents,
      closing: dates.closing,
      due: dates.due,
      status: "aberta",
    });
    return {
      account,
      // Nome do cartão como o banco manda em accounts.name; o conector (ex.: MeuPluggy) só se faltar.
      bankName: cardName(account.name, item?.connector_name ?? null),
      color: item?.connector_color ?? null,
      bank: accountBank(account, accounts, items),
      openCents,
      expectedCents,
      postedCents: openCents - expectedCents,
      lastTxDate:
        own
          .map((tx) => tx.local_date)
          .filter((date) => date <= today)
          .toSorted()
          .at(-1) ?? null,
      openDue: dates.due,
      openClosing: dates.closing,
      billCents: shown.cents,
      closing: shown.closing,
      due: shown.due,
      status: shown.status,
      usage: limitUsage(account.credit_limit_cents, null, account.available_limit_cents),
      closedBills: closed,
      recent: own.filter((tx) => !tx.is_card_payment && tx.local_date <= today).slice(0, 20),
      purchases: own.filter((tx) => !tx.is_card_payment && tx.local_date <= today),
      upcoming: own.filter((tx) => !tx.is_card_payment && tx.local_date > today),
    };
  });
}

export interface PortfolioView {
  readonly totalCents: number;
  readonly points: ReadonlyArray<DailyPoint>;
  readonly change: (period: Period) => PeriodChange;
  // Rendimento de cada dia contra o dia anterior, do mais recente para o mais antigo.
  readonly daily: (fromDate: string) => ReadonlyArray<DailyResult>;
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
    daily: (fromDate) => dailyResults(points, totalCents, today, fromDate),
    investments,
  };
}

function useInvestmentRows(owners: ReadonlyArray<string>) {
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

function monthEnd(month: string): string {
  return addDays(`${addMonthsKey(month, 1)}-01`, -1);
}

// Entradas e saídas do mês (Início, Saídas e o fluxo de caixa).
// Uma transação do mês com o grupo de saída, o rótulo e o valor com que ela entra nas somas.
export interface OutflowItem {
  readonly tx: TransactionRow;
  readonly group: OutflowGroupId;
  readonly child: string;
  readonly cents: number;
}

export interface SpendingItem {
  readonly tx: TransactionRow;
  readonly category: CategoryId;
  readonly cents: number;
}

export function useMonthFlows(month: string): MonthFlows & {
  readonly transactions: ReadonlyArray<TransactionRow>;
  // O que está somado em cada tipo de saída e em cada categoria de gasto (para abrir o detalhe).
  readonly outflowItems: ReadonlyArray<OutflowItem>;
  readonly spendingItems: ReadonlyArray<SpendingItem>;
} {
  const owners = useOwners("gastos");
  const { data: items } = useSuspenseQuery(itemsOptions(owners));
  const { data: accounts } = useSuspenseQuery(accountsOptions(owners));
  const { data: transactions } = useSuspenseQuery(
    transactionsOptions({
      owners,
      fromDate: `${month}-01`,
      toDate: monthEnd(month),
      accountIds: null,
      categoryId: null,
    }),
  );
  const blocked = blockedItemIds(items);
  const types = new Map(accounts.map((account) => [account.id, account.type]));
  const counted = transactions.filter((tx) => tx.item_id === null || !blocked.has(tx.item_id));
  const today = todayInSaoPaulo();
  const visible = counted.filter((tx) => tx.local_date <= today);
  const outflowItems = visible.flatMap((tx) => {
    const flow = toFlowTransaction(tx, types);
    const group = outflowGroup(flow);
    return group === null
      ? []
      : [{ tx, group, child: outflowChild(flow, group).name, cents: outflowCents(flow) }];
  });
  const spendingItems = visible.flatMap((tx) => {
    const flow = toFlowTransaction(tx, types);
    const cents = spendingCents(flow);
    return cents === 0 ? [] : [{ tx, category: spendingCategory(flow), cents }];
  });
  return {
    ...summarizeFlows(
      counted.map((tx) => toFlowTransaction(tx, types)),
      month,
      today,
    ),
    transactions: counted,
    outflowItems,
    spendingItems,
  };
}

// Saldo das contas no primeiro dia do mês: saldo de hoje menos tudo o que entrou e saiu delas
// desde então (inclusive transferências entre as próprias contas, que se anulam).
export function useOpeningBalance(month: string): number {
  const owners = useOwners("gastos");
  const { data: items } = useSuspenseQuery(itemsOptions(owners));
  const { data: accounts } = useSuspenseQuery(accountsOptions(owners));
  const blocked = blockedItemIds(items);
  const bank = accounts.filter(
    (account) => account.type === "BANK" && !blocked.has(account.item_id),
  );
  const today = todayInSaoPaulo();
  const { data: transactions } = useSuspenseQuery(
    transactionsOptions({
      owners,
      fromDate: `${month}-01`,
      toDate: today,
      accountIds: bank.map((account) => account.id),
      categoryId: null,
    }),
  );
  const nowCents = bank.reduce((sum, account) => sum + (account.balance_cents ?? 0), 0);
  const sinceCents = transactions.reduce((sum, tx) => sum + tx.amount_cents, 0);
  return nowCents - sinceCents;
}

export interface InvestmentGroup {
  readonly id: InvestmentCategoryId;
  readonly name: string;
  readonly cents: number;
  readonly share: number;
  readonly investments: ReadonlyArray<InvestmentRow>;
}

// Carteira por categoria do mercado, da maior para a menor.
export function groupInvestments(
  investments: ReadonlyArray<InvestmentRow>,
): ReadonlyArray<InvestmentGroup> {
  const total = investments.reduce((sum, inv) => sum + inv.gross_cents, 0);
  return INVESTMENT_CATEGORIES.flatMap((category) => {
    const own = investments.filter(
      (inv) => investmentCategory(inv.type, inv.subtype) === category.id,
    );
    const cents = own.reduce((sum, inv) => sum + inv.gross_cents, 0);
    return own.length === 0
      ? []
      : [{ ...category, cents, share: total === 0 ? 0 : cents / total, investments: own }];
  }).toSorted((a, b) => b.cents - a.cents);
}

// Cor do cartão na tela: a cor do banco (tabela de marcas), senão o violeta do Prumo.
export function cardColor(card: CardView): string {
  return card.bank?.color ?? "var(--violeta)";
}

export function cardInk(card: CardView): string {
  return card.bank?.ink ?? "var(--branco)";
}

function cardName(accountName: string | null, connectorName: string | null): string {
  const name = (accountName ?? "").trim();
  if (name !== "") {
    return name;
  }
  return connectorName === null || connectorName.trim() === "" ? "Cartão" : connectorName;
}
