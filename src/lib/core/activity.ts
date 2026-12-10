// Atividades: todas as movimentações em uma lista, com filtro por tipo e busca.
import { categoryName } from "@/lib/core/categories";

export type ActivityKind = "entrada" | "saida" | "pagamento" | "investimento";
export type ActivityFilter = "todas" | ActivityKind;

export const ACTIVITY_FILTERS: ReadonlyArray<{
  readonly id: ActivityFilter;
  readonly name: string;
}> = [
  { id: "todas", name: "Todas" },
  { id: "entrada", name: "Entradas" },
  { id: "saida", name: "Saídas" },
  { id: "pagamento", name: "Pagamentos" },
  { id: "investimento", name: "Investimentos" },
];

export function isActivityFilter(value: string): value is ActivityFilter {
  return ACTIVITY_FILTERS.some((entry) => entry.id === value);
}

export interface ActivityInput {
  readonly accountType: string | null;
  readonly amountCents: number;
  readonly categoryId: string;
  readonly isCardPayment: boolean;
  readonly description: string;
  readonly merchantName: string | null;
  readonly bankName: string;
}

// Entrada ou saída pelo sinal; fatura paga e boletos viram pagamento; aplicações e resgates, investimento.
export function activityKind(input: ActivityInput): ActivityKind {
  if (input.categoryId === "investimentos") {
    return "investimento";
  }
  if (input.isCardPayment || input.categoryId === "pagamento_fatura") {
    return "pagamento";
  }
  const money = input.accountType === "CREDIT" ? -input.amountCents : input.amountCents;
  return money > 0 ? "entrada" : "saida";
}

// Valor com sinal do ponto de vista do bolso: + entrou, − saiu.
export function signedCents(input: ActivityInput): number {
  return input.accountType === "CREDIT" ? -input.amountCents : input.amountCents;
}

function plain(text: string): string {
  return text.normalize("NFD").replaceAll(/[̀-ͯ]/gu, "").toLowerCase().trim();
}

// Busca por nome, categoria, banco ou valor ("45", "45,90").
export function matchesSearch(input: ActivityInput, search: string): boolean {
  const wanted = plain(search);
  if (wanted === "") {
    return true;
  }
  const reais = (Math.abs(input.amountCents) / 100).toFixed(2).replace(".", ",");
  const haystack = plain(
    [
      input.description,
      input.merchantName ?? "",
      categoryName(input.categoryId),
      input.bankName,
      reais,
    ].join(" "),
  );
  return haystack.includes(wanted);
}

export function matchesFilter(input: ActivityInput, filter: ActivityFilter): boolean {
  return filter === "todas" || activityKind(input) === filter;
}
