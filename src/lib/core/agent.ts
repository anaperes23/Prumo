// O que a pessoa pediu ao agente (Nick ou Julia), lido do texto em português.
// Só entende o pedido: os valores das respostas vêm sempre das contas do Prumo, no servidor.
import type { CategoryId } from "@/lib/core/categories";
import { CATEGORIES } from "@/lib/core/categories";
import { addDays } from "@/lib/core/dates";

export type AgentIntent =
  | {
      readonly kind: "anotar";
      readonly amountCents: number;
      readonly description: string;
      readonly categoryId: CategoryId;
      readonly date: string;
    }
  | {
      readonly kind: "lembrete";
      readonly title: string;
      readonly date: string;
      readonly monthlyDay: number | null;
    }
  | { readonly kind: "categorizar"; readonly search: string; readonly categoryId: CategoryId }
  | { readonly kind: "pergunta"; readonly question: AgentQuestion }
  | { readonly kind: "ajuda" };

export type AgentQuestion =
  | { readonly kind: "gasto_categoria"; readonly categoryId: CategoryId }
  | { readonly kind: "gasto_texto"; readonly text: string }
  | { readonly kind: "gasto_total" }
  | { readonly kind: "entradas" }
  | { readonly kind: "saldo" }
  | { readonly kind: "investido" }
  | { readonly kind: "fatura" }
  | { readonly kind: "posso_gastar"; readonly amountCents: number };

function plain(text: string): string {
  return text
    .normalize("NFD")
    .replaceAll(/[̀-ͯ]/gu, "")
    .toLowerCase()
    .replaceAll(/\s+/gu, " ")
    .trim();
}

// Palavras que levam a uma categoria do Prumo (além do próprio nome da categoria).
const KEYWORDS: ReadonlyArray<readonly [CategoryId, ReadonlyArray<string>]> = [
  ["mercado", ["mercado", "supermercado", "feira", "hortifruti", "atacadao", "padaria", "acougue"]],
  [
    "alimentacao",
    [
      "almoco",
      "jantar",
      "cafe",
      "lanche",
      "restaurante",
      "ifood",
      "delivery",
      "pizza",
      "bar",
      "comida",
    ],
  ],
  [
    "transporte",
    ["uber", "99", "taxi", "gasolina", "combustivel", "posto", "onibus", "metro", "estacionamento"],
  ],
  ["moradia", ["aluguel", "condominio", "luz", "energia", "agua", "gas", "internet", "iptu"]],
  ["saude", ["farmacia", "remedio", "medico", "consulta", "dentista", "academia", "exame"]],
  ["educacao", ["escola", "faculdade", "curso", "livro", "mensalidade"]],
  ["assinaturas", ["netflix", "spotify", "assinatura", "streaming", "prime"]],
  ["lazer", ["cinema", "show", "viagem", "passeio", "hotel", "ingresso", "lazer"]],
  ["compras", ["roupa", "loja", "shopping", "compras", "amazon"]],
  ["servicos", ["salao", "cabelo", "barbeiro", "manicure", "lavanderia", "conserto"]],
  ["seguros", ["seguro"]],
  ["impostos", ["imposto", "iof", "tarifa", "taxa", "multa", "juros"]],
  ["emprestimos", ["emprestimo", "financiamento", "consignado"]],
  ["doacoes", ["doacao", "aposta", "dizimo"]],
];

function words(text: string): ReadonlyArray<string> {
  return plain(text)
    .split(/[^a-z0-9]+/u)
    .filter((word) => word !== "");
}

// Categoria citada no texto: primeiro pelo nome da categoria, depois por palavra-chave.
export function guessCategory(text: string): CategoryId | null {
  const clean = plain(text);
  for (const category of CATEGORIES) {
    if (category.spending && clean.includes(plain(category.name))) {
      return category.id;
    }
  }
  const list = words(text);
  for (const [id, keys] of KEYWORDS) {
    if (keys.some((key) => list.includes(key))) {
      return id;
    }
  }
  return null;
}

// Primeiro valor em reais do texto: "45", "45,90", "R$ 1.200,00", "1200 reais".
export function findAmountCents(text: string): number | null {
  const match =
    /(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?(?!\s*(?:\/|h\b|horas|x\b))/iu.exec(text);
  if (match === null) {
    return null;
  }
  const whole = Number((match[1] ?? "0").replaceAll(".", ""));
  const decimals = match[2] === undefined ? 0 : Number(match[2].padEnd(2, "0"));
  const cents = whole * 100 + decimals;
  return cents > 0 ? cents : null;
}

function nextMonthlyDate(today: string, day: number): string {
  const [year, month, todayDay] = today.split("-").map(Number);
  const y = year ?? 1970;
  const m = month ?? 1;
  const thisMonth = `${String(y)}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  if (day >= (todayDay ?? 1)) {
    return thisMonth;
  }
  const next = m === 12 ? [y + 1, 1] : [y, m + 1];
  return `${String(next[0])}-${String(next[1]).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// Data pedida no lembrete: "amanhã", "hoje", "dia 10", "todo dia 10", "15/12".
export interface ReminderWhen {
  readonly date: string;
  readonly monthlyDay: number | null;
}

export function findWhen(text: string, today: string): ReminderWhen {
  const clean = plain(text);
  const monthly = /todo (?:dia|mes(?: no dia)?) (\d{1,2})/u.exec(clean);
  if (monthly !== null) {
    const day = Math.min(28, Math.max(1, Number(monthly[1])));
    return { date: nextMonthlyDate(today, day), monthlyDay: day };
  }
  const full = /(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/u.exec(clean);
  if (full !== null) {
    const year = full[3] === undefined ? today.slice(0, 4) : full[3].padStart(4, "20");
    const date = `${year}-${(full[2] ?? "1").padStart(2, "0")}-${(full[1] ?? "1").padStart(2, "0")}`;
    return {
      date:
        date < today && full[3] === undefined
          ? `${String(Number(year) + 1)}${date.slice(4)}`
          : date,
      monthlyDay: null,
    };
  }
  const day = /\bdia (\d{1,2})\b/u.exec(clean);
  if (day !== null) {
    return {
      date: nextMonthlyDate(today, Math.min(31, Math.max(1, Number(day[1])))),
      monthlyDay: null,
    };
  }
  if (clean.includes("depois de amanha")) {
    return { date: addDays(today, 2), monthlyDay: null };
  }
  if (clean.includes("amanha")) {
    return { date: addDays(today, 1), monthlyDay: null };
  }
  if (clean.includes("semana que vem") || clean.includes("proxima semana")) {
    return { date: addDays(today, 7), monthlyDay: null };
  }
  return { date: today, monthlyDay: null };
}

const DATE_WORDS =
  /\b(todo (dia|mes)( no dia)?( \d{1,2})?|dia \d{1,2}|\d{1,2}\/\d{1,2}(\/\d{2,4})?|depois de amanha|amanha|hoje|semana que vem|proxima semana)\b/gu;

function tidy(text: string): string {
  const cleaned = text
    .replaceAll(/\s+/gu, " ")
    .replaceAll(/^[\s:,.-]+|[\s:,.!?-]+$/gu, "")
    .trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function reminderTitle(original: string): string {
  const clean = plain(original)
    .replace(
      /^(me )?(lembra|lembre|lembrar|lembrete|avisa|avise)( me)?( de| do| da| que)?[:\s]*/u,
      "",
    )
    .replaceAll(DATE_WORDS, " ");
  return tidy(clean) === "" ? "Lembrete" : tidy(clean);
}

const STOP: ReadonlySet<string> = new Set([
  "categoriza",
  "categorize",
  "categorizar",
  "muda",
  "mude",
  "mudar",
  "troca",
  "troque",
  "trocar",
  "coloca",
  "coloque",
  "passa",
  "passe",
  "marca",
  "marque",
  "essa",
  "esta",
  "aquela",
  "compra",
  "compras",
  "gasto",
  "fatura",
  "conta",
  "corrente",
  "cartao",
  "categoria",
  "nao",
  "que",
  "foi",
  "era",
  "uma",
]);

const VERB =
  /\b(categoriza|categorize|categorizar|muda|mude|mudar|troca|troque|trocar|coloca|coloque|passa|passe|marca|marque)\b/u;

// "Muda a compra X para Y", "categoriza X como Y", "essa compra X é Y, não Z".
function splitRecategorize(clean: string): AgentIntent | null {
  const isNot = /\b(?:e|eh) (?:uma? )?([a-z ]+?),? nao\b/u.exec(clean);
  if (!VERB.test(clean) && isNot === null) {
    return null;
  }
  let before = clean;
  let target = "";
  const arrow = /^(.*)\b(?:para|pra|como)\b(.*)$/u.exec(clean);
  if (arrow !== null) {
    before = arrow[1] ?? "";
    target = arrow[2] ?? "";
  } else if (isNot !== null) {
    before = clean.slice(0, isNot.index);
    target = isNot[1] ?? "";
  }
  const categoryId = target === "" ? null : guessCategory(target);
  if (categoryId === null) {
    return null;
  }
  const search = words(before)
    .filter((word) => word.length > 2 && !STOP.has(word))
    .join(" ");
  return search === "" ? null : { kind: "categorizar", search, categoryId };
}

const NOTE_START =
  /^(anota(r)?|anote|registra(r)?|registre|gastei|paguei|comprei|torrei|saiu|foi)\b[:\s]*/u;

function noteDescription(original: string): string {
  const clean = plain(original)
    .replace(NOTE_START, "")
    .replaceAll(/(r\$\s*)?\d{1,3}(\.\d{3})*(,\d{1,2})?|\d+(,\d{1,2})?/gu, " ")
    .replaceAll(/\b(reais|real|conto|contos|pila|no pix|em dinheiro|no debito|hoje|ontem)\b/gu, " ")
    .replace(/^\s*(de|do|da|no|na|em|com|pra|para)\s+/u, "");
  return tidy(clean);
}

function questionOf(clean: string, original: string): AgentQuestion | null {
  if (/posso gastar|da pra gastar|consigo gastar/u.test(clean)) {
    const amount = findAmountCents(original);
    return amount === null ? null : { kind: "posso_gastar", amountCents: amount };
  }
  if (/\bsaldo\b|quanto (eu )?tenho (na|em) conta/u.test(clean)) {
    return { kind: "saldo" };
  }
  if (/investid|investimento|carteira/u.test(clean)) {
    return { kind: "investido" };
  }
  if (/\bfatura/u.test(clean)) {
    return { kind: "fatura" };
  }
  if (/quanto (eu )?(recebi|entrou|ganhei)|entradas/u.test(clean)) {
    return { kind: "entradas" };
  }
  if (/quanto (eu )?(gastei|gasto|saiu|paguei)|meus gastos|gastos do mes/u.test(clean)) {
    const target =
      /(?:com|em|no|na|de) ([a-z0-9 ]+?)(?: (?:este|esse|neste|nesse) mes| no mes)?$/u.exec(clean);
    const category = guessCategory(clean);
    if (category !== null) {
      return { kind: "gasto_categoria", categoryId: category };
    }
    const text = target?.[1]?.trim() ?? "";
    if (text !== "" && !["mes", "este mes", "esse mes", "total"].includes(text)) {
      return { kind: "gasto_texto", text };
    }
    return { kind: "gasto_total" };
  }
  return null;
}

// Lê a mensagem e devolve o pedido. `today` é o dia de São Paulo (AAAA-MM-DD).
export function interpret(message: string, today: string): AgentIntent {
  const clean = plain(message);
  if (clean === "") {
    return { kind: "ajuda" };
  }
  if (/^(me )?(lembra|lembre|lembrar|lembrete|avisa|avise)\b|\bme lembr/u.test(clean)) {
    const when = findWhen(message, today);
    return { kind: "lembrete", title: reminderTitle(message), ...when };
  }
  const question = questionOf(clean, message);
  if (question !== null || clean.endsWith("?")) {
    return question === null ? { kind: "ajuda" } : { kind: "pergunta", question };
  }
  const recategorize = splitRecategorize(clean);
  if (recategorize !== null) {
    return recategorize;
  }
  const amount = findAmountCents(message);
  if (amount !== null && (NOTE_START.test(clean) || guessCategory(clean) !== null)) {
    const description = noteDescription(message);
    const yesterday = /\bontem\b/u.test(clean);
    return {
      kind: "anotar",
      amountCents: amount,
      description: description === "" ? "Gasto anotado" : description,
      categoryId: guessCategory(clean) ?? "outros",
      date: yesterday ? addDays(today, -1) : today,
    };
  }
  return { kind: "ajuda" };
}
