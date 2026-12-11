// Entradas e saídas do mês: dinheiro que entrou e saiu das contas correntes (regime de caixa).
// Compra no cartão não é saída no dia da compra: sai da conta quando a fatura é paga, e aparece
// aqui como "Faturas de cartão". Assim nada conta duas vezes.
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
  // Conta de origem; serve para casar uma transferência entre contas da pessoa com a outra ponta.
  readonly accountId?: string | null;
  readonly isCardPayment: boolean;
  readonly isManual: boolean;
  readonly status: "PENDING" | "POSTED";
}

export type OutflowGroupId =
  "faturas" | "mes" | "emprestimos" | "encargos" | "aportes" | "transferencias" | "propria";

export type InflowGroupId = "propria" | "salario" | "pix" | "rendimentos" | "reembolsos" | "outras";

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
  { id: "faturas", name: "Faturas de cartão", note: "Pagamentos de fatura feitos da conta" },
  { id: "mes", name: "Gastos na conta", note: "Débitos, Pix, boletos e contas, por categoria" },
  { id: "emprestimos", name: "Empréstimos", note: "Parcelas de crédito e financiamento" },
  { id: "encargos", name: "Encargos", note: "IOF, juros, tarifas e impostos" },
  { id: "aportes", name: "Aportes", note: "Dinheiro que foi para investimentos" },
  { id: "transferencias", name: "Pix e transferências", note: "Enviados para outras pessoas" },
  { id: "propria", name: "Para outras contas suas", note: "Contas suas que não estão conectadas" },
];

export const INFLOW_GROUPS: ReadonlyArray<{
  readonly id: InflowGroupId;
  readonly name: string;
  readonly note: string;
}> = [
  { id: "propria", name: "De outras contas suas", note: "Contas suas que não estão conectadas" },
  { id: "salario", name: "Salário", note: "Salário e renda fixa" },
  { id: "pix", name: "Pix e transferências", note: "Recebidos de outras pessoas" },
  { id: "rendimentos", name: "Rendimentos", note: "Juros e resgates de investimentos" },
  { id: "reembolsos", name: "Reembolsos", note: "Estornos e devoluções" },
  { id: "outras", name: "Outras entradas", note: "O que não se encaixa acima" },
];

function plain(text: string | null): string {
  return (text ?? "").toLowerCase().trim();
}

// Quanto saiu da conta (centavos > 0), ou 0 quando não saiu. Cartão nunca conta aqui.
export function outflowCents(tx: FlowTransaction): number {
  if (tx.accountType === "CREDIT") {
    return 0;
  }
  return tx.amountCents < 0 ? -tx.amountCents : 0;
}

// Transferência entre contas da própria pessoa (Pix para si mesma, TED entre contas).
export function isSelfTransfer(tx: FlowTransaction): boolean {
  return tx.isInternalTransfer || plain(tx.pluggyCategory) === "same person transfer";
}

// Entre duas contas conectadas a transferência some (sai de uma e entra na outra). Quando a outra
// conta não está no Prumo, ela é dinheiro que entrou ou saiu de verdade: vira "De/Para outras
// contas suas". summarizeFlows tira os pares casados antes de chegar aqui.
function ignored(tx: FlowTransaction): boolean {
  return tx.isCardPayment && tx.accountType === "CREDIT";
}

const PAIR_DAYS = 3;

function dayNumber(iso: string): number {
  return Date.parse(`${iso}T12:00:00Z`) / 86_400_000;
}

// Índices das transferências entre contas da pessoa que têm a outra ponta numa conta conectada.
export function matchedSelfTransfers(rows: ReadonlyArray<FlowTransaction>): ReadonlySet<number> {
  const matched = new Set<number>();
  rows.forEach((tx, index) => {
    if (matched.has(index) || !isSelfTransfer(tx) || tx.amountCents <= 0) {
      return;
    }
    const other = rows.findIndex(
      (candidate, position) =>
        !matched.has(position) &&
        position !== index &&
        candidate.amountCents === -tx.amountCents &&
        (candidate.accountId ?? null) !== (tx.accountId ?? null) &&
        Math.abs(dayNumber(candidate.localDate) - dayNumber(tx.localDate)) <= PAIR_DAYS,
    );
    if (other >= 0) {
      matched.add(index);
      matched.add(other);
    }
  });
  return matched;
}

// Grupo de saída de uma transação; null quando ela não é saída (entrada, pagamento de fatura…).
export function outflowGroup(tx: FlowTransaction): OutflowGroupId | null {
  // Só o que sai da conta corrente (ou anotado à mão); o cartão entra pelo pagamento da fatura.
  if (ignored(tx) || tx.accountType === "CREDIT" || tx.amountCents >= 0) {
    return null;
  }
  if (isSelfTransfer(tx)) {
    return "propria";
  }
  switch (tx.categoryId) {
    case "pagamento_fatura":
      return "faturas";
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
  return "mes";
}

// Grupo de entrada: só dinheiro que entrou em conta corrente (não conta estorno de cartão).
export function inflowGroup(tx: FlowTransaction): InflowGroupId | null {
  if (
    ignored(tx) ||
    tx.accountType !== "BANK" ||
    tx.amountCents <= 0 ||
    tx.categoryId === "pagamento_fatura"
  ) {
    return null;
  }
  if (isSelfTransfer(tx)) {
    return "propria";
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
  const inMonth = rows.filter(
    (tx) => monthOf(tx.localDate) === month && (today === null || tx.localDate <= today),
  );
  const paired = matchedSelfTransfers(inMonth);
  for (const [index, tx] of inMonth.entries()) {
    if (paired.has(index)) {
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
    accountId: row.account_id,
    isCardPayment: row.is_card_payment,
    isManual: row.is_manual,
    status: row.status === "PENDING" ? "PENDING" : "POSTED",
  };
}
