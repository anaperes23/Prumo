// Conversa com o agente (Nick ou Julia) dentro do app: entende o pedido e monta a resposta com os números.
// Sem modelo de IA por enquanto: regras simples para anotar, categorizar, lembrar e tirar dúvidas.
import type { CategoryId } from "@/lib/core/categories";
import { CATEGORIES } from "@/lib/core/categories";
import { addDays } from "@/lib/core/dates";
import { formatCents, parseCents } from "@/lib/core/money";

export type AgentMode = "anotar" | "categorizar" | "lembrete" | "duvida";

export const AGENT_MODES: ReadonlyArray<{
  readonly id: AgentMode;
  readonly name: string;
  readonly example: string;
}> = [
  { id: "anotar", name: "Anotar", example: "Gastei 45 no mercado" },
  {
    id: "categorizar",
    name: "Categorizar",
    example: "A compra da Amazon foi presente, muda para compras",
  },
  { id: "lembrete", name: "Lembrete", example: "Me lembra do aluguel todo dia 10" },
  { id: "duvida", name: "Dúvida", example: "Quanto gastei este mês?" },
];

export function isAgentMode(value: string): value is AgentMode {
  return AGENT_MODES.some((mode) => mode.id === value);
}

export type DoubtTopic = "gastos" | "saldo" | "fatura" | "investimentos" | "posso_gastar" | "outro";

export type Intent =
  | {
      readonly kind: "anotar";
      readonly cents: number | null;
      readonly description: string;
      readonly categoryId: CategoryId;
    }
  | { readonly kind: "lembrete"; readonly text: string; readonly day: string | null }
  | {
      readonly kind: "categorizar";
      readonly query: string | null;
      readonly categoryId: CategoryId | null;
    }
  | { readonly kind: "duvida"; readonly topic: DoubtTopic; readonly cents: number | null };

function plain(text: string): string {
  return text.normalize("NFD").replaceAll(/[̀-ͯ]/gu, "").toLowerCase().trim();
}

const MONEY = /(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)/u;

// Primeiro valor em reais da frase, em centavos.
export function findCents(text: string): number | null {
  const found = MONEY.exec(plain(text));
  return found?.[1] === undefined ? null : parseCents(found[1]);
}

const HINTS: ReadonlyArray<readonly [CategoryId, RegExp]> = [
  ["mercado", /(mercado|supermercado|feira|hortifruti|atacad)/u],
  ["alimentacao", /(ifood|restaurante|almoco|jantar|lanche|padaria|cafe|bar\b|pizza)/u],
  ["transporte", /(uber|99|taxi|gasolina|combustivel|posto|onibus|metro|estacionamento|pedagio)/u],
  ["moradia", /(aluguel|condominio|luz|energia|agua|internet|gas\b)/u],
  ["saude", /(farmacia|remedio|medico|consulta|dentista|academia|exame)/u],
  ["educacao", /(escola|faculdade|curso|livro)/u],
  ["assinaturas", /(netflix|spotify|assinatura|streaming|prime|disney)/u],
  ["lazer", /(cinema|show|viagem|hotel|passeio|ingresso)/u],
  ["compras", /(roupa|loja|shopping|presente|amazon|mercado livre|shopee)/u],
  ["seguros", /(seguro)/u],
];

export function guessCategory(text: string): CategoryId {
  const clean = plain(text);
  return HINTS.find(([, pattern]) => pattern.test(clean))?.[0] ?? "outros";
}

// Nome de categoria citado na frase ("muda para mercado").
export function mentionedCategory(text: string): CategoryId | null {
  const clean = plain(text);
  const found = CATEGORIES.filter((category) => category.spending).find(
    (category) => clean.includes(plain(category.name)) || clean.includes(category.id),
  );
  return found?.id ?? null;
}

// "dia 10" vira a próxima data com esse dia; "amanhã" e "hoje" também valem.
export function reminderDay(text: string, today: string): string | null {
  const clean = plain(text);
  if (clean.includes("amanha")) {
    return addDays(today, 1);
  }
  if (/\bhoje\b/u.test(clean)) {
    return today;
  }
  const found = /\bdia\s+(\d{1,2})\b/u.exec(clean);
  const day = Number(found?.[1] ?? "0");
  if (day < 1 || day > 31) {
    return null;
  }
  const [year, month, current] = today.split("-").map(Number);
  const base = (year ?? 1970) * 12 + ((month ?? 1) - 1) + (day >= (current ?? 1) ? 0 : 1);
  const lastDay = new Date(Date.UTC(Math.floor(base / 12), (base % 12) + 1, 0)).getUTCDate();
  return `${String(Math.floor(base / 12))}-${String((base % 12) + 1).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
}

function modeFromText(clean: string): AgentMode {
  if (/\b(gastei|paguei|comprei|anota)/u.test(clean)) {
    return "anotar";
  }
  if (/\blembr/u.test(clean)) {
    return "lembrete";
  }
  if (/(categori|muda (a|para|pra)|troca (a|para|pra))/u.test(clean)) {
    return "categorizar";
  }
  return "duvida";
}

const STOP = new Set([
  "a",
  "o",
  "as",
  "os",
  "da",
  "do",
  "das",
  "dos",
  "de",
  "na",
  "no",
  "em",
  "para",
  "pra",
  "foi",
  "era",
  "compra",
  "muda",
  "mudar",
  "troca",
  "trocar",
  "categoria",
  "categorizar",
  "como",
  "que",
  "fatura",
  "cartao",
  "conta",
  "corrente",
  "um",
  "uma",
  "e",
  "minha",
  "meu",
]);

// A palavra que identifica a compra: a mais longa fora das palavras comuns e do nome da categoria.
function purchaseQuery(text: string, categoryId: CategoryId | null): string | null {
  const category = CATEGORIES.find((entry) => entry.id === categoryId);
  const skip = new Set(category === undefined ? [] : plain(category.name).split(" "));
  const words = plain(text)
    .split(/[^a-z0-9]+/u)
    .filter((word) => word.length >= 3 && !STOP.has(word) && !skip.has(word));
  return words.toSorted((a, b) => b.length - a.length)[0] ?? null;
}

function doubtTopic(clean: string): DoubtTopic {
  if (/posso gastar|da pra gastar|consigo gastar/u.test(clean)) {
    return "posso_gastar";
  }
  if (/fatura|cartao/u.test(clean)) {
    return "fatura";
  }
  if (/invest|rend/u.test(clean)) {
    return "investimentos";
  }
  if (/saldo|conta corrente|quanto tenho/u.test(clean)) {
    return "saldo";
  }
  if (/gast|saida|saiu/u.test(clean)) {
    return "gastos";
  }
  return "outro";
}

export function readIntent(text: string, chosen: AgentMode | null, today: string): Intent {
  const clean = plain(text);
  const mode = chosen ?? modeFromText(clean);
  if (mode === "anotar") {
    const description = text
      .replace(/^\s*(gastei|paguei|comprei|anota(r)?)\s*/iu, "")
      .replace(MONEY, "")
      .replace(/^\s*(reais|real)?\s*(no|na|em|de|com)?\s*/iu, "")
      .trim();
    return {
      kind: "anotar",
      cents: findCents(text),
      description: description === "" ? "Gasto anotado" : description.slice(0, 80),
      categoryId: guessCategory(text),
    };
  }
  if (mode === "lembrete") {
    const reminder = text.replace(/^\s*me\s+lembr[ae]\s+(de\s+|do\s+|da\s+)?/iu, "").trim();
    return {
      kind: "lembrete",
      text: (reminder === "" ? text : reminder).slice(0, 200),
      day: reminderDay(text, today),
    };
  }
  if (mode === "categorizar") {
    const categoryId = mentionedCategory(text);
    return { kind: "categorizar", query: purchaseQuery(text, categoryId), categoryId };
  }
  return { kind: "duvida", topic: doubtTopic(clean), cents: findCents(text) };
}

export interface Numbers {
  readonly monthSpentCents: number;
  readonly topCategory: string | null;
  readonly balanceCents: number;
  readonly openBillsCents: number;
  readonly nextDue: string | null;
  readonly investedCents: number;
  readonly daysLeftInMonth: number;
}

// Resposta para a dúvida com os números do usuário. Não é recomendação de investimento.
export function answerDoubt(topic: DoubtTopic, cents: number | null, numbers: Numbers): string {
  if (topic === "gastos") {
    const top =
      numbers.topCategory === null ? "" : ` A categoria que mais pesou foi ${numbers.topCategory}.`;
    return `Neste mês você gastou ${formatCents(numbers.monthSpentCents)} até agora.${top}`;
  }
  if (topic === "saldo") {
    return `Somando as contas conectadas, você tem ${formatCents(numbers.balanceCents)}.`;
  }
  if (topic === "fatura") {
    const due = numbers.nextDue === null ? "" : ` O próximo vencimento é ${numbers.nextDue}.`;
    return `As faturas abertas somam ${formatCents(numbers.openBillsCents)}.${due}`;
  }
  if (topic === "investimentos") {
    return `Seus investimentos somam ${formatCents(numbers.investedCents)} hoje.`;
  }
  if (topic === "posso_gastar") {
    const free = numbers.balanceCents - numbers.openBillsCents;
    if (cents === null) {
      return `Tirando as faturas abertas do saldo, sobram ${formatCents(free)}. Me diga o valor que você quer gastar.`;
    }
    const after = free - cents;
    if (after < 0) {
      return `Hoje não cabe: tirando as faturas abertas, sobram ${formatCents(free)} e faltariam ${formatCents(-after)}.`;
    }
    const perDay =
      numbers.daysLeftInMonth > 0 ? Math.floor(after / numbers.daysLeftInMonth) : after;
    return `Cabe. Depois desse gasto, sobram ${formatCents(after)} já tirando as faturas abertas, cerca de ${formatCents(perDay)} por dia até o fim do mês.`;
  }
  return "Posso anotar um gasto, mudar a categoria de uma compra, criar um lembrete ou responder sobre gastos, saldo, faturas e investimentos.";
}
