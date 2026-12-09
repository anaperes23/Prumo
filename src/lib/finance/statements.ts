import { isSpending } from "@/lib/finance/analysis";
import { findBank } from "@/lib/finance/banks";
import type { EntrySource, PaymentMethod, Transaction } from "@/lib/finance/transactions";

export type StatementKind = "conta" | "fatura";

export const OTHER_CATEGORY = "Outros";
// Paying the card invoice from the account: the purchases themselves are in the invoice.
export const INVOICE_PAYMENT = "Pagamento de fatura";
export const SALARY = "Salário";
export const STATEMENT_CATEGORIES: ReadonlyArray<string> = [
  "Mercado",
  "Restaurantes",
  "Delivery",
  "Padaria e café",
  "Transporte",
  "Combustível",
  "Moradia",
  "Contas de casa",
  "Celular e internet",
  "Assinaturas",
  "Compras online",
  "Roupas",
  "Saúde",
  "Farmácia",
  "Academia",
  "Lazer",
  "Viagem",
  "Pet",
  "Tarifas",
  INVOICE_PAYMENT,
  SALARY,
  OTHER_CATEGORY,
];
export const MAXIMUM_LINES = 400;

const DESCRIPTION_LENGTH = 120;
const MERCHANT_LENGTH = 40;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/u;
const PIX_PATTERN = /\bpix\b/iu;

// One line as it was read from the file, before any rule is applied.
export interface ReadLine {
  readonly date: string;
  readonly description: string;
  readonly amount: number;
  readonly direction: "saida" | "entrada";
  readonly category: string;
}

export interface StatementLine {
  readonly date: string;
  readonly description: string;
  readonly merchant: string;
  readonly category: string;
  readonly amount: number;
  readonly kind: "gasto" | "entrada";
  readonly method: PaymentMethod;
}

function methodOf(kind: StatementKind, description: string): PaymentMethod {
  if (kind === "fatura") {
    return "Crédito";
  }
  return PIX_PATTERN.test(description) ? "Pix" : "Débito";
}

const INVOICE_PAYMENT_PATTERN = /\bfatura\b|\bcartao (?:de )?credito\b/u;

function withoutAccents(text: string): string {
  return text.normalize("NFD").replaceAll(/\p{M}/gu, "").toLowerCase();
}

// In an account statement, money leaving to pay the credit card ("Pagamento de fatura",
// "Gastos cartão de crédito"): the purchases behind it are in the invoice file.
export function isInvoicePayment(description: string): boolean {
  return INVOICE_PAYMENT_PATTERN.test(withoutAccents(description));
}

// Each kind of file has its own categories: only the account pays invoices and receives salary.
function categoryOf(line: ReadLine, kind: StatementKind, description: string): string {
  if (kind === "conta" && line.direction === "saida" && isInvoicePayment(description)) {
    return INVOICE_PAYMENT;
  }
  const known = STATEMENT_CATEGORIES.includes(line.category) ? line.category : OTHER_CATEGORY;
  if (kind === "fatura" && (known === INVOICE_PAYMENT || known === SALARY)) {
    return OTHER_CATEGORY;
  }
  return known;
}

// The reader says what the document really is. When it is the other kind of file, that wins over
// what the person picked, so an invoice never feeds the account and a statement never feeds the card.
export function detectedKind(chosen: StatementKind, document: string): StatementKind {
  return document === "conta" || document === "fatura" ? document : chosen;
}

// Keeps only lines that can enter the account: a real past date, a positive amount and a
// description. The account statement brings everything that came in and went out; a card invoice
// only brings purchases, so payments and credits are left out.
export function cleanLines(
  lines: ReadonlyArray<ReadLine>,
  kind: StatementKind,
  todayIso: string,
): Array<StatementLine> {
  return lines
    .flatMap((line): Array<StatementLine> => {
      const description = line.description.trim().slice(0, DESCRIPTION_LENGTH);
      const amount = Math.round(Math.abs(line.amount) * 100) / 100;
      const valid =
        DATE_PATTERN.test(line.date) &&
        line.date <= todayIso &&
        Number.isFinite(amount) &&
        amount > 0 &&
        description !== "";
      if (!valid || (kind === "fatura" && line.direction === "entrada")) {
        return [];
      }
      return [
        {
          date: line.date,
          description,
          merchant: description.slice(0, MERCHANT_LENGTH).trim(),
          category: categoryOf(line, kind, description),
          amount,
          kind: line.direction === "entrada" ? "entrada" : "gasto",
          method: methodOf(kind, description),
        },
      ];
    })
    .toSorted((first, second) => second.date.localeCompare(first.date))
    .slice(0, MAXIMUM_LINES);
}

const BANK_NAMES: ReadonlyArray<readonly [string, RegExp]> = [
  ["nubank", /\bnu ?bank\b|\bnu pagamentos\b/u],
  ["itau", /\bitau\b/u],
  ["bradesco", /\bbradesco\b/u],
  ["santander", /\bsantander\b/u],
  ["bb", /\bbanco do brasil\b|\bbb\b|\bourocard\b/u],
  ["caixa", /\bcaixa\b|\bcef\b/u],
  ["inter", /\bbanco inter\b|\binter\b/u],
  ["c6", /\bc6\b/u],
  ["picpay", /\bpic ?pay\b/u],
  ["mercadopago", /\bmercado ?pago\b/u],
  ["pagbank", /\bpag ?bank\b|\bpagseguro\b/u],
  ["neon", /\bneon\b/u],
  ["sicredi", /\bsicredi\b/u],
  ["sicoob", /\bsicoob\b/u],
  ["btg", /\bbtg\b/u],
  ["xp", /\bxp\b/u],
];

// Finds which of the app's banks a name (from the file or its title) refers to.
export function matchBank(name: string): string | null {
  const plain = name
    .normalize("NFD")
    .replaceAll(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll(/[_.-]+/gu, " ");
  const found = BANK_NAMES.find(
    ([code, pattern]) => pattern.test(plain) && findBank(code) !== undefined,
  );
  return found === undefined ? null : found[0];
}

export interface StatementSummary {
  readonly count: number;
  readonly spent: number;
  readonly received: number;
  readonly from: string;
  readonly to: string;
}

function total(lines: ReadonlyArray<StatementLine>, kind: StatementLine["kind"]): number {
  const cents = lines
    .filter((line) => line.kind === kind)
    .reduce((sum, line) => sum + Math.round(line.amount * 100), 0);
  return cents / 100;
}

export function summarizeStatement(lines: ReadonlyArray<StatementLine>): StatementSummary {
  const dates = lines
    .map((line) => line.date)
    .toSorted((first, second) => first.localeCompare(second));
  return {
    count: lines.length,
    spent: total(lines, "gasto"),
    received: total(lines, "entrada"),
    from: dates.at(0) ?? "",
    to: dates.at(-1) ?? "",
  };
}

// A saved statement line, as the database returns it.
export interface StatementRow {
  readonly id: string;
  readonly upload_id: string;
  readonly bank_code: string;
  readonly entry_date: string;
  readonly description: string;
  readonly merchant: string;
  readonly category: string;
  readonly amount: number;
  readonly kind: string;
  readonly method: string;
}

function readMethod(method: string): PaymentMethod {
  return method === "Pix" ? "Pix" : "Débito";
}

// Saved lines as entries, each marked with the kind of file it came from. Account lines keep what
// came in and went out; invoice lines are always card purchases.
export function toTransactions(
  rows: ReadonlyArray<StatementRow>,
  kinds: ReadonlyMap<string, string> = new Map(),
): Array<Transaction> {
  return rows.map((row) => {
    const kind = kinds.get(row.upload_id) ?? (row.method === "Crédito" ? "fatura" : "conta");
    const source: EntrySource = kind === "fatura" ? "fatura" : "conta";
    const spending = source === "fatura" || row.kind !== "entrada";
    const paysInvoice = source === "conta" && spending && isInvoicePayment(row.description);
    return {
      id: `extrato|${row.id}`,
      bankCode: row.bank_code,
      date: row.entry_date,
      time: "12:00",
      merchant: row.merchant,
      description: row.description,
      category: paysInvoice ? INVOICE_PAYMENT : row.category,
      amount: row.amount,
      kind: spending ? "gasto" : "entrada",
      method: source === "fatura" ? "Crédito" : readMethod(row.method),
      source,
      installments: 1,
      recurring: false,
      uploadId: row.upload_id,
    };
  });
}

// A category the person corrected for a shop replaces the one read from the statement.
export function applyCategories(
  entries: ReadonlyArray<Transaction>,
  corrections: ReadonlyMap<string, string>,
): Array<Transaction> {
  return entries.map((entry) => {
    const category = corrections.get(entry.merchant);
    return category === undefined ? entry : { ...entry, category };
  });
}

// A purchase the person asked the assistant to write down.
export interface NotedRow {
  readonly id: string;
  readonly kind: string;
  readonly text: string;
  readonly amount: number | null;
  readonly category: string;
  readonly day: string;
}

export const NOTED_BANK = "anotado";

export function notedSpending(rows: ReadonlyArray<NotedRow>, todayIso: string): Array<Transaction> {
  return rows.flatMap((row): Array<Transaction> => {
    if (row.kind !== "gasto" || row.amount === null || row.day > todayIso) {
      return [];
    }
    return [
      {
        id: `nota|${row.id}`,
        bankCode: NOTED_BANK,
        date: row.day,
        time: "12:00",
        merchant: row.text,
        description: "Anotado por você",
        category: row.category,
        amount: row.amount,
        kind: "gasto",
        method: "Débito",
        source: "anotado",
        installments: 1,
        recurring: false,
      },
    ];
  });
}

// Everything known up to today, newest first.
export function sortEntries(
  entries: ReadonlyArray<Transaction>,
  todayIso: string,
): Array<Transaction> {
  return entries
    .filter((entry) => entry.date <= todayIso)
    .toSorted((first, second) =>
      `${second.date}${second.time}`.localeCompare(`${first.date}${first.time}`),
    );
}

// With an invoice sent, its purchases are the spending: the payment of the invoice that shows in
// the account statement is left out, so the same money is not counted twice.
export function withoutPaidInvoices(
  entries: ReadonlyArray<Transaction>,
  hasInvoice: boolean,
): Array<Transaction> {
  return entries.filter(
    (entry) => !(hasInvoice && isSpending(entry) && entry.category === INVOICE_PAYMENT),
  );
}

const MONTHLY_BILLS: ReadonlySet<string> = new Set([
  "Moradia",
  "Contas de casa",
  "Celular e internet",
  "Assinaturas",
  "Academia",
]);

// What comes back every month: the bills of the house, subscriptions and the salary. The category
// decides, so correcting a category also corrects this.
export function markRecurring(entries: ReadonlyArray<Transaction>): Array<Transaction> {
  return entries.map((entry) => ({
    ...entry,
    recurring: isSpending(entry) ? MONTHLY_BILLS.has(entry.category) : entry.category === SALARY,
  }));
}

// What the file says about the account or the card, before any rule is applied.
export interface ReadFacts {
  readonly closingBalance: number | null;
  readonly balanceDate: string;
  readonly invoiceTotal: number | null;
  readonly dueDate: string;
  readonly cardLimit: number | null;
  readonly cardName: string;
  readonly cardLastDigits: string;
}

export interface StatementFacts {
  readonly closingBalance: number | null;
  readonly balanceDate: string | null;
  readonly invoiceTotal: number | null;
  readonly dueDate: string | null;
  readonly cardLimit: number | null;
  readonly cardName: string | null;
  readonly cardLastDigits: string | null;
}

export const NO_FACTS: StatementFacts = {
  closingBalance: null,
  balanceDate: null,
  invoiceTotal: null,
  dueDate: null,
  cardLimit: null,
  cardName: null,
  cardLastDigits: null,
};

const CARD_NAME_LENGTH = 40;
const LAST_DIGITS = /^\d{4}$/u;

function roundCents(value: number | null): number | null {
  return value === null || !Number.isFinite(value) ? null : Math.round(value * 100) / 100;
}

function positive(value: number | null): number | null {
  const rounded = roundCents(value);
  return rounded !== null && rounded > 0 ? rounded : null;
}

// Keeps only what belongs to the kind of file: an account statement brings the balance left in
// the account, an invoice brings its total, due date and the card. Anything unreadable is empty.
export function cleanFacts(
  facts: ReadFacts,
  kind: StatementKind,
  todayIso: string,
): StatementFacts {
  if (kind === "conta") {
    const closingBalance = roundCents(facts.closingBalance);
    const dated = DATE_PATTERN.test(facts.balanceDate) && facts.balanceDate <= todayIso;
    return {
      ...NO_FACTS,
      closingBalance,
      balanceDate: closingBalance !== null && dated ? facts.balanceDate : null,
    };
  }
  const name = facts.cardName.trim().slice(0, CARD_NAME_LENGTH).trim();
  const digits = facts.cardLastDigits.trim();
  return {
    ...NO_FACTS,
    invoiceTotal: positive(facts.invoiceTotal),
    dueDate: DATE_PATTERN.test(facts.dueDate) ? facts.dueDate : null,
    cardLimit: positive(facts.cardLimit),
    cardName: name === "" ? null : name,
    cardLastDigits: LAST_DIGITS.test(digits) ? digits : null,
  };
}
