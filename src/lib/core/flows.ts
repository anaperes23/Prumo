// Entradas e saídas do mês por tipo, como no design: o fluxo de caixa da tela Saídas e os cards do Início.
import type { CategoryId } from "@/lib/core/categories";
import { countsAsSpending, isCategoryId } from "@/lib/core/categories";

export type OutflowKind = "mes" | "parcelas" | "emprestimos" | "encargos" | "aportes";
export type InflowKind = "salario" | "pix" | "reembolsos" | "rendimentos" | "resgates" | "outras";

export const OUTFLOW_KINDS: ReadonlyArray<{
  readonly id: OutflowKind;
  readonly name: string;
  readonly note: string;
}> = [
  { id: "mes", name: "Gastos do mês", note: "Compras e débitos do mês, por categoria" },
  { id: "parcelas", name: "Compras passadas", note: "Parcelas de compras de outros meses" },
  { id: "emprestimos", name: "Empréstimos", note: "Parcelas e amortizações" },
  { id: "encargos", name: "Encargos", note: "IOF, juros e tarifas" },
  { id: "aportes", name: "Aportes em investimento", note: "Dinheiro que foi para investimentos" },
];

export const INFLOW_KINDS: ReadonlyArray<{ readonly id: InflowKind; readonly name: string }> = [
  { id: "salario", name: "Salário" },
  { id: "pix", name: "Pix recebidos" },
  { id: "reembolsos", name: "Reembolsos" },
  { id: "rendimentos", name: "Rendimentos" },
  { id: "resgates", name: "Resgates" },
  { id: "outras", name: "Outras entradas" },
];

export interface FlowTransaction {
  readonly accountType: string | null;
  readonly amountCents: number;
  readonly categoryId: string;
  readonly pluggyCategory: string | null;
  readonly description: string;
  readonly paymentMethod: string | null;
  readonly installmentNumber: number | null;
  readonly isInternalTransfer: boolean;
  readonly isCardPayment: boolean;
  readonly isManual: boolean;
  readonly status: string;
}

const CHARGES = new Set([
  "tax on financial operations",
  "bank fees",
  "account fees",
  "wire transfer fees and atm fees",
  "credit card fees",
  "late payment and overdraft costs",
  "interests charged",
]);

const CHARGE_TEXT = /\b(iof|juros|tarifa|anuidade|encargo|multa)\b/iu;
const SALARY_TEXT = /(sal[aá]rio|folha|proventos|pro[- ]?labore)/iu;
const REFUND_TEXT = /(estorno|reembolso|devolu[cç][aã]o|cashback)/iu;

function plain(text: string | null): string {
  return (text ?? "").toLowerCase().trim();
}

// Quanto saiu do bolso: no cartão a compra vem positiva; na conta o débito vem negativo.
export function outflowCents(tx: FlowTransaction): number {
  if (tx.accountType === "CREDIT") {
    return tx.amountCents;
  }
  return -tx.amountCents;
}

// Tipo de saída de uma transação; null quando não é saída (entrada, transferência entre contas, fatura).
export function outflowKind(tx: FlowTransaction): OutflowKind | null {
  if (tx.status !== "POSTED" || tx.isCardPayment || tx.isInternalTransfer) {
    return null;
  }
  const isCard = tx.accountType === "CREDIT";
  if (!isCard && !tx.isManual && tx.amountCents >= 0) {
    return null;
  }
  const category: CategoryId = isCategoryId(tx.categoryId) ? tx.categoryId : "outros";
  if (category === "pagamento_fatura" || category === "transferencias" || category === "receitas") {
    return null;
  }
  if (CHARGES.has(plain(tx.pluggyCategory)) || CHARGE_TEXT.test(tx.description)) {
    return "encargos";
  }
  if (category === "investimentos") {
    return "aportes";
  }
  if (category === "emprestimos") {
    return "emprestimos";
  }
  if (isCard && tx.installmentNumber !== null && tx.installmentNumber > 1) {
    return "parcelas";
  }
  return countsAsSpending(category) ? "mes" : null;
}

// Tipo de entrada; só conta dinheiro que chegou numa conta e não veio de outra conta sua.
export function inflowKind(tx: FlowTransaction): InflowKind | null {
  if (tx.status !== "POSTED" || tx.accountType !== "BANK" || tx.amountCents <= 0) {
    return null;
  }
  if (tx.isInternalTransfer || tx.categoryId === "pagamento_fatura") {
    return null;
  }
  const pluggy = plain(tx.pluggyCategory);
  if (pluggy === "salary" || SALARY_TEXT.test(tx.description)) {
    return "salario";
  }
  if (pluggy === "interests") {
    return "rendimentos";
  }
  if (tx.categoryId === "investimentos") {
    return "resgates";
  }
  if (REFUND_TEXT.test(tx.description)) {
    return "reembolsos";
  }
  if (plain(tx.paymentMethod) === "pix" || tx.categoryId === "transferencias") {
    return "pix";
  }
  return "outras";
}

export interface FlowPart<Id extends string> {
  readonly id: Id;
  readonly name: string;
  readonly cents: number;
}

export interface MonthFlow {
  readonly inCents: number;
  readonly outCents: number;
  // Entradas − saídas; negativo quando saiu mais do que entrou.
  readonly leftCents: number;
  readonly inflows: ReadonlyArray<FlowPart<InflowKind>>;
  readonly outflows: ReadonlyArray<FlowPart<OutflowKind>>;
  // Categorias dos gastos do mês, da maior para a menor.
  readonly categories: ReadonlyArray<FlowPart<CategoryId>>;
}

export function monthFlow(
  transactions: ReadonlyArray<FlowTransaction>,
  categoryName: (id: CategoryId) => string,
): MonthFlow {
  const inflow = new Map<InflowKind, number>();
  const outflow = new Map<OutflowKind, number>();
  const byCategory = new Map<CategoryId, number>();
  for (const tx of transactions) {
    const inKind = inflowKind(tx);
    if (inKind !== null) {
      inflow.set(inKind, (inflow.get(inKind) ?? 0) + tx.amountCents);
      continue;
    }
    const outKind = outflowKind(tx);
    if (outKind === null) {
      continue;
    }
    const cents = outflowCents(tx);
    outflow.set(outKind, (outflow.get(outKind) ?? 0) + cents);
    if (outKind === "mes") {
      const id: CategoryId = isCategoryId(tx.categoryId) ? tx.categoryId : "outros";
      byCategory.set(id, (byCategory.get(id) ?? 0) + cents);
    }
  }
  const inflows = INFLOW_KINDS.flatMap((kind) => {
    const cents = inflow.get(kind.id) ?? 0;
    return cents > 0 ? [{ id: kind.id, name: kind.name, cents }] : [];
  });
  const outflows = OUTFLOW_KINDS.flatMap((kind) => {
    const cents = outflow.get(kind.id) ?? 0;
    return cents > 0 ? [{ id: kind.id, name: kind.name, cents }] : [];
  });
  const categories = Array.from(byCategory.entries())
    .filter(([, cents]) => cents > 0)
    .toSorted((a, b) => b[1] - a[1])
    .map(([id, cents]) => ({ id, name: categoryName(id), cents }));
  const inCents = inflows.reduce((sum, part) => sum + part.cents, 0);
  const outCents = outflows.reduce((sum, part) => sum + part.cents, 0);
  return { inCents, outCents, leftCents: inCents - outCents, inflows, outflows, categories };
}
