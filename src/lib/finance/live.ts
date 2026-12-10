import type { AccountRow, TransactionRow } from "@/hooks/use-accounts";
import type { CardSummary } from "@/lib/finance/analysis";
import { cardSummary } from "@/lib/finance/analysis";
import type { ConnectedBank } from "@/lib/finance/banks";
import type { AssetKind } from "@/lib/finance/investments";
import { categoryFor, productKind } from "@/lib/finance/pluggy";
import { isInvoicePayment } from "@/lib/finance/statements";
import type { Transaction } from "@/lib/finance/transactions";

const TONE = "bg-bank-roxo text-bank-on";

function productType(account: AccountRow): string {
  const subtype = account.subtype ?? "";
  return subtype.trim() === "" ? account.type : subtype;
}

function isCredit(account: AccountRow): boolean {
  return productKind(account.type, account.subtype) === "fatura";
}

function isCash(account: AccountRow): boolean {
  return productKind(account.type, account.subtype) === "conta";
}

export function accountTitle(type: string, name: string | null): string {
  const base = name !== null && name.trim() !== "" ? name.trim() : "Conta";
  const normalized = `${type} ${base}`.toUpperCase();
  const savings = normalized.includes("SAVING") || normalized.includes("POUPAN");
  const checking =
    normalized.includes("CHECKING") ||
    normalized.includes("CORRENTE") ||
    type.toUpperCase() === "BANK";
  if (savings) {
    return base.toUpperCase().includes("POUPAN") ? base : `${base} · Poupança`;
  }
  if (checking && type.toUpperCase() !== "BANK") {
    return base.toUpperCase().includes("CORRENTE") ? base : `${base} · Conta corrente`;
  }
  return base;
}

function initialsOf(name: string): string {
  const letters = name
    .split("·")[0]
    ?.trim()
    .split(/\s+/u)
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return letters === undefined || letters === "" ? "··" : letters;
}

function reais(cents: number | null): number {
  return (cents ?? 0) / 100;
}

function dayOf(value: string | null): string | null {
  const day = (value ?? "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/u.test(day) ? day : null;
}

function lastDigits(number: string | null): string | null {
  const digits = (number ?? "").replaceAll(/\D/gu, "");
  return digits.length >= 4 ? digits.slice(-4) : null;
}

function cashBank(account: AccountRow): ConnectedBank {
  const name = accountTitle(productType(account), account.name);
  return {
    code: account.id,
    name,
    initials: initialsOf(name),
    toneClass: TONE,
    balance: reais(account.balance_cents),
    balanceDate: null,
    hasAccount: true,
    card: null,
  };
}

function entryOf(account: AccountRow, row: TransactionRow): Transaction | null {
  const credit = isCredit(account);
  if (!credit && !isCash(account)) {
    return null;
  }
  const incoming = (row.type ?? "").toUpperCase() === "CREDIT";
  const description = row.description ?? "Lançamento";
  const paysInvoice = !credit && !incoming && isInvoicePayment(description);
  return {
    id: row.id,
    bankCode: account.id,
    date: row.date.slice(0, 10),
    time: "12:00",
    merchant: description.slice(0, 40),
    description,
    category: paysInvoice ? "Pagamento de fatura" : categoryFor(row.category),
    amount: Math.abs(row.amount_cents) / 100,
    kind: !credit && incoming ? "entrada" : "gasto",
    method: credit ? "Crédito" : /\bpix\b/iu.test(description) ? "Pix" : "Débito",
    source: credit ? "fatura" : "conta",
    installments: 1,
    recurring: false,
    uploadId: account.id,
  };
}

export interface LiveFinance {
  readonly banks: Array<ConnectedBank>;
  readonly cards: Array<CardSummary>;
  readonly entries: Array<Transaction>;
}

// One row per Pluggy account. Cash stays in the balance; a card's balance is the invoice.
export function liveFinance(
  accounts: ReadonlyArray<AccountRow>,
  transactions: ReadonlyArray<TransactionRow>,
  today: Date,
): LiveFinance {
  const cash = accounts.filter((account) => isCash(account));
  const cards = accounts.filter((account) => isCredit(account));
  const banks = cash.map(cashBank);
  const known = new Map(accounts.map((account) => [account.id, account]));
  const entries = transactions.flatMap((row) => {
    const account = known.get(row.account_id);
    if (account === undefined) {
      return [];
    }
    const entry = entryOf(account, row);
    return entry === null ? [] : [entry];
  });
  return {
    banks,
    entries,
    cards: cards.map((account) => {
      const trimmed = (account.name ?? "").trim();
      const name = trimmed === "" ? "Cartão" : trimmed;
      const card = {
        uploadId: account.id,
        name,
        lastDigits: lastDigits(account.number),
        limit:
          account.credit_limit_cents === null || account.credit_limit_cents === 0
            ? null
            : reais(account.credit_limit_cents),
        invoiceTotal: Math.abs(reais(account.balance_cents)),
        dueDate: dayOf(account.due_date),
      };
      const bank: ConnectedBank = {
        code: account.id,
        name,
        initials: initialsOf(name),
        toneClass: TONE,
        balance: 0,
        balanceDate: null,
        hasAccount: false,
        card,
      };
      return cardSummary(bank, card, entries, today);
    }),
  };
}

export function assetKindOf(type: string): AssetKind {
  const normalized = type.toUpperCase();
  if (normalized.includes("EQUITY") || normalized.includes("STOCK") || normalized.includes("ETF")) {
    return normalized.includes("REAL_ESTATE") || normalized.includes("FII")
      ? "Fundos imobiliários"
      : normalized.includes("ETF")
        ? "Fundos e ETFs"
        : "Ações";
  }
  if (normalized.includes("REAL_ESTATE") || normalized.includes("FII")) {
    return "Fundos imobiliários";
  }
  if (normalized.includes("FUND") || normalized.includes("MUTUAL")) {
    return "Fundos e ETFs";
  }
  if (normalized.includes("CRYPTO")) {
    return "Cripto";
  }
  return "Renda fixa";
}
