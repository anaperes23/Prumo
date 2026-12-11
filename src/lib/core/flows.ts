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
  readonly isCardPayment: boolean;
  readonly isManual: boolean;
  readonly status: "PENDING" | "POSTED";
}

export type OutflowGroupId =
  "faturas" | "mes" | "emprestimos" | "encargos" | "aportes" | "transferencias";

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
  // Gastos do mês por categoria: débitos da conta e compras no cartão (veja spendingCents).
  readonly monthCategories: ReadonlyArray<CategorySlice>;
  // Cada grupo de saída aberto em categorias (a última coluna do fluxo de caixa).
  readonly outflowChildren: ReadonlyArray<FlowChild>;
}

export interface FlowChild {
  readonly group: OutflowGroupId;
  readonly key: string;
  readonly name: string;
  readonly cents: number;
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
  {
    id: "transferencias",
    name: "Pix e transferências",
    note: "Para outras pessoas e entre suas contas",
  },
];

export const INFLOW_GROUPS: ReadonlyArray<{
  readonly id: InflowGroupId;
  readonly name: string;
  readonly note: string;
}> = [
  { id: "salario", name: "Salário", note: "Salário e renda fixa" },
  { id: "pix", name: "Pix e transferências", note: "De outras pessoas e entre suas contas" },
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

// Transferências entre contas da pessoa contam como entrada e saída ("De/Para outras contas
// suas"), como ela pediu: o que entra numa conta e sai de outra aparece dos dois lados.
function ignored(tx: FlowTransaction): boolean {
  return tx.isCardPayment && tx.accountType === "CREDIT";
}

// Grupo de saída de uma transação; null quando ela não é saída (entrada, pagamento de fatura…).
export function outflowGroup(tx: FlowTransaction): OutflowGroupId | null {
  // Só o que sai da conta corrente (ou anotado à mão); o cartão entra pelo pagamento da fatura.
  if (ignored(tx) || tx.accountType === "CREDIT" || tx.amountCents >= 0) {
    return null;
  }
  if (isSelfTransfer(tx)) {
    return "transferencias";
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
    return "pix";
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

// Categoria de uma saída dentro do grupo dela (o nível mais fino do fluxo de caixa).
export interface ChildLabel {
  readonly key: string;
  readonly name: string;
}

export function outflowChild(tx: FlowTransaction, group: OutflowGroupId): ChildLabel {
  switch (group) {
    case "transferencias":
      return isSelfTransfer(tx)
        ? { key: "suas-contas", name: "Entre suas contas" }
        : { key: "outras-pessoas", name: "Para outras pessoas" };
    case "encargos": {
      const pluggy = plain(tx.pluggyCategory);
      if (pluggy.includes("financial operations")) {
        return { key: "iof", name: "IOF" };
      }
      if (pluggy.includes("interest") || pluggy.includes("late payment")) {
        return { key: "juros", name: "Juros e multas" };
      }
      return { key: "tarifas", name: "Tarifas e impostos" };
    }
    case "faturas":
      return { key: "faturas", name: "Faturas pagas" };
    case "emprestimos":
      return { key: "emprestimos", name: "Parcelas" };
    case "aportes":
      return { key: "aportes", name: "Investimentos" };
    case "mes":
      break;
  }
  const id: CategoryId = isCategoryId(tx.categoryId) ? tx.categoryId : "outros";
  const key: CategoryId = countsAsSpending(id) ? id : "outros";
  return { key, name: categoryName(key) };
}

// Gasto do mês (por competência): débito da conta que é gasto (grupo "Gastos na conta") e compra no
// cartão no dia da compra; estorno no cartão abate. Pagamento de fatura, transferência, aporte e
// empréstimo não são gasto. Assim a lista por categoria soma tudo o que foi consumido no mês, e
// o detalhe de cada categoria mostra exatamente essas transações.
export function spendingCents(tx: FlowTransaction): number {
  if (tx.accountType === "CREDIT") {
    if (tx.isCardPayment || isSelfTransfer(tx) || tx.categoryId === "pagamento_fatura") {
      return 0;
    }
    return tx.amountCents;
  }
  return outflowGroup(tx) === "mes" ? outflowCents(tx) : 0;
}

// Categoria em que o gasto entra na lista (o que não conta como gasto vai para "Outros").
export function spendingCategory(tx: FlowTransaction): CategoryId {
  const id: CategoryId = isCategoryId(tx.categoryId) ? tx.categoryId : "outros";
  return countsAsSpending(id) ? id : "outros";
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
  const children = new Map<string, FlowChild>();
  const inMonth = rows.filter(
    (tx) => monthOf(tx.localDate) === month && (today === null || tx.localDate <= today),
  );
  for (const tx of inMonth) {
    const out = outflowGroup(tx);
    if (out !== null) {
      const cents = outflowCents(tx);
      outSums.set(out, (outSums.get(out) ?? 0) + cents);
      const child = outflowChild(tx, out);
      const childKey = `${out}:${child.key}`;
      children.set(childKey, {
        group: out,
        key: child.key,
        name: child.name,
        cents: (children.get(childKey)?.cents ?? 0) + cents,
      });
    }
    const spent = spendingCents(tx);
    if (spent !== 0) {
      const key = spendingCategory(tx);
      categories.set(key, (categories.get(key) ?? 0) + spent);
    }
    if (out !== null) {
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
    outflowChildren: Array.from(children.values())
      .filter((child) => child.cents > 0)
      .toSorted((a, b) => b.cents - a.cents),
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
