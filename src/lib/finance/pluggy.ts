// Rules that give a bank account connected through Pluggy the same shape a sent file has, so
// every screen keeps reading one kind of data. No React, no database, no network.
import type { ReadFacts, StatementKind, StatementLine } from "@/lib/finance/statements";
import {
  cleanLines,
  INVOICE_PAYMENT,
  MAXIMUM_LINES,
  OTHER_CATEGORY,
  SALARY,
} from "@/lib/finance/statements";

// How far back the movements of a connected account are read.
export const HISTORY_DAYS = 90;

// An account or card as the bank reports it.
export interface LinkedAccount {
  readonly id: string;
  readonly type: string;
  readonly subtype: string | null;
  readonly name: string | null;
  readonly marketingName: string | null;
  readonly number: string | null;
  readonly balance: number | null;
  readonly creditLimit: number | null;
  readonly dueDate: string | null;
}

// One movement as the bank reports it.
export interface LinkedMovement {
  readonly id: string;
  readonly date: string;
  readonly description: string | null;
  readonly amount: number;
  readonly type: string;
  readonly status: string | null;
  readonly category: string | null;
}

export interface LinkedLine extends StatementLine {
  readonly transactionId: string;
}

// A bank account feeds what the account statement feeds; a credit card feeds what the invoice
// feeds. Anything else the bank reports (investments, loans) has no place in the app yet.
// Pluggy sandbox and real connectors use several type strings for the same concept.
export function accountKind(type: string): StatementKind | null {
  const normalized = type.toUpperCase();
  if (
    normalized === "BANK" ||
    normalized === "CHECKING" ||
    normalized === "SAVINGS" ||
    normalized === "CHECKING_ACCOUNT" ||
    normalized === "SAVINGS_ACCOUNT"
  ) {
    return "conta";
  }
  if (normalized === "CREDIT" || normalized === "CREDIT_CARD" || normalized === "CREDITCARD") {
    return "fatura";
  }
  return null;
}

// Pluggy sends a broad type (BANK, CREDIT) and a product subtype. The subtype wins.
export function productKind(type: string, subtype: string | null): StatementKind | null {
  return accountKind(subtype ?? "") ?? accountKind(type);
}

const DIGITS = 4;
const DAY_LENGTH = 10;

function lastDigits(number: string | null): string {
  const digits = (number ?? "").replaceAll(/\D/gu, "");
  return digits.length >= DIGITS ? digits.slice(-DIGITS) : "";
}

// The balance of the account as of today, or the card's open invoice, due date and limit.
export function accountFacts(account: LinkedAccount, todayIso: string): ReadFacts {
  return {
    closingBalance: account.balance,
    balanceDate: todayIso,
    invoiceTotal: account.balance,
    dueDate: (account.dueDate ?? "").slice(0, DAY_LENGTH),
    cardLimit: account.creditLimit,
    cardName: account.marketingName ?? account.name ?? "",
    cardLastDigits: lastDigits(account.number),
  };
}

// The name the connection shows where the sent files are listed.
export function accountLabel(account: LinkedAccount, kind: StatementKind): string {
  const digits = lastDigits(account.number);
  const title = kind === "conta" ? "Conta conectada" : "Cartão conectado";
  return digits === "" ? title : `${title} · final ${digits}`;
}

const DATE_ONLY = /T00:00:00(?:\.0+)?Z$/u;
const SAO_PAULO_BEHIND_MS = 10_800_000;

// The day of a movement in Brazil. A date sent without a time stays as it is; a real moment is
// moved from universal time to Brasília time, so a purchase late at night keeps its day.
export function movementDay(date: string): string {
  const moment = Date.parse(date);
  if (date.length <= DAY_LENGTH || DATE_ONLY.test(date) || Number.isNaN(moment)) {
    return date.slice(0, DAY_LENGTH);
  }
  return new Date(moment - SAO_PAULO_BEHIND_MS).toISOString().slice(0, DAY_LENGTH);
}

const CATEGORIES: ReadonlyArray<readonly [RegExp, string]> = [
  [/credit card payment/u, INVOICE_PAYMENT],
  [/salary/u, SALARY],
  [/delivery/u, "Delivery"],
  [/grocer|supermarket/u, "Mercado"],
  [/baker|coffee/u, "Padaria e café"],
  [/eating out|restaurant|food and drink/u, "Restaurantes"],
  [/gas station|fuel/u, "Combustível"],
  [/taxi|ride|transport|parking|toll|bicycle/u, "Transporte"],
  [/rent|housing|mortgage/u, "Moradia"],
  [/utilit|electricity|water|houseware/u, "Contas de casa"],
  [/telecommunication|internet|mobile/u, "Celular e internet"],
  [/digital service|streaming|subscription/u, "Assinaturas"],
  [/pet/u, "Pet"],
  [/pharmacy/u, "Farmácia"],
  [/health|hospital|dentist|optometry/u, "Saúde"],
  [/gym|fitness/u, "Academia"],
  [/clothing/u, "Roupas"],
  [/shopping|electronics|bookstore/u, "Compras online"],
  [/travel|airport|accom+odation|mileage/u, "Viagem"],
  [/leisure|entertainment|cinema|ticket|gaming|gambling/u, "Lazer"],
  [/fee|interests charged|tax on financial/u, "Tarifas"],
];

// The app's category for the one the bank connection gives. Unknown or absent stays "Outros";
// the person can correct it later, as with a sent file.
export function categoryFor(category: string | null): string {
  const text = (category ?? "").toLowerCase();
  const found = CATEGORIES.find(([pattern]) => pattern.test(text));
  return found === undefined ? OTHER_CATEGORY : found[1];
}

// The movements that enter the app, newest first, under the same rules as a sent file: money in
// and out for an account, only purchases for a card. Movements the bank has not settled yet are
// left out, because they can still change or vanish.
export function linkedLines(
  movements: ReadonlyArray<LinkedMovement>,
  kind: StatementKind,
  todayIso: string,
): Array<LinkedLine> {
  return movements
    .flatMap((movement): Array<LinkedLine> => {
      if (movement.status === "PENDING") {
        return [];
      }
      const [line] = cleanLines(
        [
          {
            date: movementDay(movement.date),
            description: movement.description ?? "",
            amount: movement.amount,
            direction: movement.type === "CREDIT" ? "entrada" : "saida",
            category: categoryFor(movement.category),
          },
        ],
        kind,
        todayIso,
      );
      return line === undefined ? [] : [{ ...line, transactionId: movement.id }];
    })
    .toSorted((first, second) => second.date.localeCompare(first.date))
    .slice(0, MAXIMUM_LINES);
}
