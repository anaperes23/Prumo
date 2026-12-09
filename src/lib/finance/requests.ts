import { shiftMonth, sumAmounts } from "@/lib/finance/analysis";
import type { LimitDetail } from "@/lib/finance/daily-limit";
import { monthlyFor } from "@/lib/finance/goals";
import {
  biggestRise,
  groupOf,
  inGroup,
  inMonth,
  lastFullMonth,
  merchantLines,
} from "@/lib/finance/groups";
import { STATEMENT_CATEGORIES } from "@/lib/finance/statements";
import type { Transaction } from "@/lib/finance/transactions";
import {
  formatMoney,
  formatMonth,
  formatMonthName,
  formatReais,
  formatShortDay,
  toIsoDate,
} from "@/lib/format";

export type Verb = "anotar" | "perguntar" | "explicar" | "criar" | "lembrar" | "corrigir" | "outro";

// What the assistant understood from the sentence. The AI fills this in and nothing else.
export interface ParsedRequest {
  readonly verb: Verb;
  readonly amount: number | null;
  readonly category: string;
  readonly merchant: string;
  // A date as AAAA-MM-DD, or empty.
  readonly day: string;
  readonly name: string;
}

export type Action =
  | {
      readonly kind: "gasto";
      readonly text: string;
      readonly amount: number;
      readonly category: string;
      readonly day: string;
    }
  | { readonly kind: "lembrete"; readonly text: string; readonly day: string }
  | {
      readonly kind: "meta";
      readonly name: string;
      readonly target: number;
      readonly monthly: number;
    }
  | { readonly kind: "categoria"; readonly merchant: string; readonly category: string };

export interface Reply {
  readonly answer: string;
  // The calculation or the note behind the answer; empty when there is none.
  readonly detail: string;
  // The button that confirms the change; empty when nothing changes.
  readonly button: string;
  readonly action: Action | null;
}

export interface RequestContext {
  readonly today: Date;
  readonly limit: LimitDetail;
  readonly entries: ReadonlyArray<Transaction>;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/u;
const MAXIMUM_AMOUNT = 1_000_000;
const NAME_LENGTH = 60;

function plain(answer: string, detail = ""): Reply {
  return { answer, detail, button: "", action: null };
}

function validAmount(amount: number | null): amount is number {
  return amount !== null && Number.isFinite(amount) && amount > 0 && amount <= MAXIMUM_AMOUNT;
}

function categoryOf(text: string): string {
  return STATEMENT_CATEGORIES.find((category) => category === text) ?? "Outros";
}

function dayWord(iso: string, todayIso: string): string {
  return iso === todayIso ? `hoje, ${formatShortDay(iso)}` : `em ${formatShortDay(iso)}`;
}

function note(parsed: ParsedRequest, context: RequestContext): Reply {
  if (!validAmount(parsed.amount)) {
    return plain("Qual foi o valor? Diga, por exemplo: gastei 45 no mercado.");
  }
  const todayIso = toIsoDate(context.today);
  const day = DATE_PATTERN.test(parsed.day) && parsed.day <= todayIso ? parsed.day : todayIso;
  const category = categoryOf(parsed.category);
  const left = Math.max(0, Math.round((context.limit.leftToday - parsed.amount) * 100) / 100);
  return {
    answer: `Anoto ${formatMoney(parsed.amount)} em ${category}, ${dayWord(day, todayIso)}?`,
    detail: day === todayIso ? `Depois disso, hoje ainda cabem ${formatMoney(left)}.` : "",
    button: "Anotar",
    action: {
      kind: "gasto",
      text: (parsed.merchant.trim() === "" ? category : parsed.merchant.trim()).slice(
        0,
        NAME_LENGTH,
      ),
      amount: Math.round(parsed.amount * 100) / 100,
      category,
      day,
    },
  };
}

// Free money − the purchase, then ÷ the other days until the next income.
function ask(parsed: ParsedRequest, context: RequestContext): Reply {
  const { limit } = context.limit;
  const until = formatShortDay(context.limit.nextIncome);
  const free = Math.max(0, limit.available);
  if (!validAmount(parsed.amount)) {
    return plain(
      `Hoje você pode gastar ${formatMoney(limit.amount)}.`,
      `Ficam ${formatReais(Math.round(free))} livres até ${until}, em ${String(limit.days)} dias.`,
    );
  }
  const after = free - parsed.amount;
  if (after < 0) {
    return plain(
      `Não cabe sem apertar: faltariam ${formatReais(Math.round(-after))} até ${until}.`,
      `Livre até ${until}: ${formatReais(Math.round(free))}.`,
    );
  }
  const otherDays = Math.max(1, limit.days - 1);
  return plain(
    `Cabe. Ficam ${formatReais(Math.round(after))} até ${until}, ${formatReais(Math.round(after / otherDays))} por dia nos outros dias.`,
    `${formatReais(Math.round(free))} livres − ${formatReais(Math.round(parsed.amount))} = ${formatReais(Math.round(after))}, divididos por ${String(otherDays)} dias.`,
  );
}

function explain(parsed: ParsedRequest, context: RequestContext): Reply {
  const monthKey = lastFullMonth(context.today);
  const before = shiftMonth(monthKey, -1);
  const group = parsed.category.trim() === "" ? null : groupOf(categoryOf(parsed.category));
  const scope = group === null ? context.entries : inGroup(context.entries, group);
  const now = sumAmounts(inMonth(scope, monthKey));
  const earlier = sumAmounts(inMonth(scope, before));
  const difference = Math.round(now - earlier);
  const subject = group ?? "Seus gastos";
  let change = `o mesmo que em ${formatMonthName(before)}`;
  if (difference !== 0) {
    change = `${formatReais(Math.abs(difference))} ${difference > 0 ? "acima" : "abaixo"} de ${formatMonthName(before)}`;
  }
  const top = biggestRise(merchantLines(scope, monthKey));
  return plain(
    `${subject} em ${formatMonthName(monthKey)}: ${formatMoney(now)}, ${change}.`,
    top === null
      ? ""
      : `A maior alta foi em ${top.merchant}: ${formatMoney(top.total)}, ${formatReais(Math.round(top.total - top.average))} acima da média dessa loja.`,
  );
}

function create(parsed: ParsedRequest, context: RequestContext): Reply {
  if (!validAmount(parsed.amount)) {
    return plain("Quanto você quer juntar? Diga, por exemplo: meta de 3 mil até julho.");
  }
  const name = (parsed.name.trim() === "" ? "Minha meta" : parsed.name.trim()).slice(
    0,
    NAME_LENGTH,
  );
  const todayIso = toIsoDate(context.today);
  const dated = DATE_PATTERN.test(parsed.day) && parsed.day > todayIso;
  const monthly = dated ? monthlyFor(parsed.amount, parsed.day.slice(0, 7), context.today) : 0;
  return {
    answer: dated
      ? `Crio a meta ${name}: ${formatReais(parsed.amount)} até ${formatMonth(parsed.day.slice(0, 7)).toLowerCase()}, guardando ${formatReais(monthly)} por mês?`
      : `Crio a meta ${name}, de ${formatReais(parsed.amount)}? Depois você escolhe quanto guardar por mês.`,
    detail: dated ? "O valor por mês entra na conta do seu limite do dia." : "",
    button: "Criar meta",
    action: { kind: "meta", name, target: Math.round(parsed.amount * 100) / 100, monthly },
  };
}

function remind(parsed: ParsedRequest, context: RequestContext): Reply {
  const text = parsed.name.trim().slice(0, NAME_LENGTH);
  if (text === "") {
    return plain("Do que você quer lembrar? Diga, por exemplo: me lembra do aluguel dia 10.");
  }
  const todayIso = toIsoDate(context.today);
  const day = DATE_PATTERN.test(parsed.day) && parsed.day >= todayIso ? parsed.day : todayIso;
  return {
    answer: `Guardo o lembrete "${text}" para ${formatShortDay(day)}?`,
    detail: "O lembrete fica nesta tela. O aviso por mensagem ainda não está ativo.",
    button: "Guardar lembrete",
    action: { kind: "lembrete", text, day },
  };
}

function correct(parsed: ParsedRequest, context: RequestContext): Reply {
  const merchant = context.entries.find(
    (entry) => entry.merchant.toLowerCase() === parsed.merchant.trim().toLowerCase(),
  )?.merchant;
  const category = STATEMENT_CATEGORIES.find((item) => item === parsed.category);
  if (merchant === undefined || category === undefined) {
    return plain(
      "Diga a loja e a categoria certa. Por exemplo: iFood é Lazer.",
      `Categorias: ${STATEMENT_CATEGORIES.join(", ")}.`,
    );
  }
  return {
    answer: `Passo a contar ${merchant} como ${category}?`,
    detail: "Vale para as compras dessa loja que já estão no extrato e para as próximas.",
    button: "Corrigir",
    action: { kind: "categoria", merchant, category },
  };
}

// Turns what was understood into an answer and, when something changes, the action to confirm.
export function replyFor(parsed: ParsedRequest, context: RequestContext): Reply {
  switch (parsed.verb) {
    case "anotar": {
      return note(parsed, context);
    }
    case "perguntar": {
      return ask(parsed, context);
    }
    case "explicar": {
      return explain(parsed, context);
    }
    case "criar": {
      return create(parsed, context);
    }
    case "lembrar": {
      return remind(parsed, context);
    }
    case "corrigir": {
      return correct(parsed, context);
    }
    case "outro": {
      return plain("Não entendi o pedido. Tente com um dos exemplos acima.");
    }
    default: {
      return parsed.verb;
    }
  }
}
