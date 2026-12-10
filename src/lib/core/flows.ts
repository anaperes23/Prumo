// Entradas e saídas do mês: de onde o dinheiro veio e para onde foi, a partir das transações.
// Convenção do banco: conta (BANK) entrada > 0 e saída < 0; cartão (CREDIT) compra > 0, estorno < 0.
import type { CategoryId } from "@/lib/core/categories";
import { categoryName, countsAsSpending, isCategoryId } from "@/lib/core/categories";
import { monthOf } from "@/lib/core/dates";

export interface FlowTransaction {
  readonly localDate: string;
  readonly amountCents: number;
  readonly accountType: "BANK" | "CREDIT" | null;
  readonly categoryId: string;
  readonly pluggyCategory: string | null;
  readonly installmentNumber: number | null;
  readonly isInternalTransfer: boolean;
  readonly isCardPayment: boolean;
  readonly isManual: boolean;
  readonly status: "PENDING" | "POSTED";
}

export type OutflowGroupId =
  "mes" | "passadas" | "emprestimos" | "encargos" | "aportes" | "transferencias";

export type InflowGroupId = "salario" | "pix" | "rendimentos" | "reembolsos" | "outras";

export interface GroupTotal<Id extends string> {
  readonly id: Id;
  readonly name: string;
  readonly note: string;
  readonly cents: number;
  readonly share: number;
}

export interface CategorySlice {
  readonly id: CategoryId;
  readonly name: string;
  readonly cents: number;
  readonly share: number;
}

export interface MonthFlows {
  readonly month: string;
  readonly inCents: number;
  readonly outCents: number;
  // Entrou menos saiu; negativo quando saiu mais do que entrou.
  readonly leftCents: number;
  readonly inflows: ReadonlyArray<GroupTotal<InflowGroupId>>;
  readonly outflows: ReadonlyArray<GroupTotal<OutflowGroupId>>;
  // Só os gastos do mês, por categoria (o detalhe do grupo "Gastos do mês").
  readonly monthCategories: ReadonlyArray<CategorySlice>;
}

export const OUTFLOW_GROUPS: ReadonlyArray<{
  readonly id: OutflowGroupId;
  readonly name: string;
  readonly note: string;
}> = [
  { id: "mes", name: "Gastos do mês", note: "Fatura e conta, por categoria" },
  { id: "passadas", name: "Compras passadas", note: "Parcelas de compras de outros meses" },
  { id: "emprestimos", name: "Empréstimos", note: "Parcelas de crédito e financiamento" },
  { id: "encargos", name: "Encargos", note: "IOF, juros, tarifas e impostos" },
  { id: "aportes", name: "Aportes", note: "Dinheiro que foi para investimentos" },
  { id: "transferencias", name: "Pix e transferências", note: "Enviados para outras pessoas" },
];

export const INFLOW_GROUPS: ReadonlyArray<{
  readonly id: InflowGroupId;
  readonly name: string;
  readonly note: string;
}> = [
  { id: "salario", name: "Salário", note: "Salário e renda fixa" },
  { id: "pix", name: "Pix e transferências", note: "Recebidos de outras pessoas" },
  { id: "rendimentos", name: "Rendimentos", note: "Juros e resgates de investimentos" },
  { id: "reembolsos", name: "Reembolsos", note: "Estornos e devoluções" },
  { id: "outras", name: "Outras entradas", note: "O que não se encaixa acima" },
];

function plain(text: string | null): string {
  return (text ?? "").toLowerCase().trim();
}

// Quanto da transação é saída (centavos > 0), ou 0 quando ela não sai do bolso.
export function outflowCents(tx: FlowTransaction): number {
  if (tx.accountType === "CREDIT") {
    return tx.amountCents;
  }
  return tx.amountCents < 0 ? -tx.amountCents : 0;
}

// Fora das entradas e saídas: transferência entre contas da própria pessoa e pagamento de fatura
// (a compra já contou no cartão). Lançamento pendente conta: no cartão, a compra do mês fica
// pendente até a fatura fechar.
function ignored(tx: FlowTransaction): boolean {
  return (
    tx.isInternalTransfer ||
    tx.isCardPayment ||
    tx.categoryId === "pagamento_fatura" ||
    plain(tx.pluggyCategory) === "same person transfer"
  );
}

// Grupo de saída de uma transação; null quando ela não é saída (entrada, pagamento de fatura…).
export function outflowGroup(tx: FlowTransaction): OutflowGroupId | null {
  if (ignored(tx)) {
    return null;
  }
  if (tx.accountType === "BANK" && tx.amountCents >= 0 && !tx.isManual) {
    return null;
  }
  switch (tx.categoryId) {
    case "investimentos":
      return "aportes";
    case "emprestimos":
      return "emprestimos";
    case "impostos":
      return "encargos";
    case "transferencias":
      return "transferencias";
    case "receitas":
      return null;
    default:
      break;
  }
  if (tx.accountType === "CREDIT" && tx.installmentNumber !== null && tx.installmentNumber > 1) {
    return "passadas";
  }
  return "mes";
}

// Grupo de entrada: só dinheiro que entrou em conta corrente (não conta estorno de cartão).
export function inflowGroup(tx: FlowTransaction): InflowGroupId | null {
  if (ignored(tx) || tx.accountType !== "BANK" || tx.amountCents <= 0) {
    return null;
  }
  const pluggy = plain(tx.pluggyCategory);
  if (pluggy === "salary" || pluggy === "retirement") {
    return "salario";
  }
  if (pluggy === "interests" || tx.categoryId === "investimentos") {
    return "rendimentos";
  }
  if (tx.categoryId === "transferencias") {
    return "pix";
  }
  if (pluggy.includes("refund") || pluggy.includes("reversal")) {
    return "reembolsos";
  }
  if (tx.categoryId === "receitas" && pluggy === "income") {
    return "salario";
  }
  return "outras";
}

function totals<Id extends string>(
  order: ReadonlyArray<{ readonly id: Id; readonly name: string; readonly note: string }>,
  sums: ReadonlyMap<Id, number>,
): ReadonlyArray<GroupTotal<Id>> {
  const all = Array.from(sums.values()).reduce((sum, cents) => sum + Math.max(0, cents), 0);
  return order.flatMap((group) => {
    const cents = sums.get(group.id) ?? 0;
    return cents > 0 ? [{ ...group, cents, share: all === 0 ? 0 : cents / all }] : [];
  });
}

// Fotografia do mês: entradas por grupo, saídas por grupo e os gastos do mês por categoria.
// `today`: lançamentos com data futura (parcelas que o banco já manda) ficam fora até o dia deles.
export function summarizeFlows(
  rows: ReadonlyArray<FlowTransaction>,
  month: string,
  today: string | null = null,
): MonthFlows {
  const outSums = new Map<OutflowGroupId, number>();
  const inSums = new Map<InflowGroupId, number>();
  const categories = new Map<CategoryId, number>();
  for (const tx of rows) {
    if (monthOf(tx.localDate) !== month || (today !== null && tx.localDate > today)) {
      continue;
    }
    const out = outflowGroup(tx);
    if (out !== null) {
      const cents = outflowCents(tx);
      outSums.set(out, (outSums.get(out) ?? 0) + cents);
      if (out === "mes") {
        const id: CategoryId = isCategoryId(tx.categoryId) ? tx.categoryId : "outros";
        const key: CategoryId = countsAsSpending(id) ? id : "outros";
        categories.set(key, (categories.get(key) ?? 0) + cents);
      }
      continue;
    }
    const incoming = inflowGroup(tx);
    if (incoming !== null) {
      inSums.set(incoming, (inSums.get(incoming) ?? 0) + tx.amountCents);
    }
  }
  const outflows = totals(OUTFLOW_GROUPS, outSums);
  const inflows = totals(INFLOW_GROUPS, inSums);
  const outCents = outflows.reduce((sum, group) => sum + group.cents, 0);
  const inCents = inflows.reduce((sum, group) => sum + group.cents, 0);
  const monthTotal = Array.from(categories.values()).reduce(
    (sum, cents) => sum + Math.max(0, cents),
    0,
  );
  const monthCategories = Array.from(categories.entries())
    .filter(([, cents]) => cents > 0)
    .toSorted((a, b) => b[1] - a[1])
    .map(([id, cents]) => ({
      id,
      name: categoryName(id),
      cents,
      share: monthTotal === 0 ? 0 : cents / monthTotal,
    }));
  return {
    month,
    inCents,
    outCents,
    leftCents: inCents - outCents,
    inflows,
    outflows,
    monthCategories,
  };
}

// Linha de transação como vem do banco (só os campos usados aqui).
export interface FlowRow {
  readonly local_date: string;
  readonly amount_cents: number;
  readonly account_id: string | null;
  readonly category_id: string;
  readonly pluggy_category: string | null;
  readonly installment_number: number | null;
  readonly is_internal_transfer: boolean;
  readonly is_card_payment: boolean;
  readonly is_manual: boolean;
  readonly status: string;
}

export function toFlowTransaction(
  row: FlowRow,
  accountTypes: ReadonlyMap<string, string>,
): FlowTransaction {
  const type = row.account_id === null ? null : (accountTypes.get(row.account_id) ?? null);
  return {
    localDate: row.local_date,
    amountCents: row.amount_cents,
    accountType: type === "BANK" || type === "CREDIT" ? type : null,
    categoryId: row.category_id,
    pluggyCategory: row.pluggy_category,
    installmentNumber: row.installment_number,
    isInternalTransfer: row.is_internal_transfer,
    isCardPayment: row.is_card_payment,
    isManual: row.is_manual,
    status: row.status === "PENDING" ? "PENDING" : "POSTED",
  };
}
