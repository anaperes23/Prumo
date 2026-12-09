// The banks a sent file can belong to. Nothing here holds money: balances, invoices and limits
// come only from the statements and invoices the person sent.
export interface Bank {
  readonly code: string;
  readonly name: string;
  readonly initials: string;
  readonly toneClass: string;
}

export const OTHER_BANK = "outro";

const ROXO = "bg-bank-roxo text-bank-on";
const LARANJA = "bg-bank-laranja text-bank-on";
const AMBAR = "bg-bank-ambar text-bank-on";
const GRAFITE = "bg-bank-grafite text-bank-on";
const VERMELHO = "bg-bank-vermelho text-bank-on";
const LIMA = "bg-highlight text-highlight-foreground";

export const BANKS: ReadonlyArray<Bank> = [
  { code: "nubank", name: "Nubank", initials: "Nu", toneClass: ROXO },
  { code: "itau", name: "Itaú", initials: "It", toneClass: LARANJA },
  { code: "bradesco", name: "Bradesco", initials: "Br", toneClass: VERMELHO },
  { code: "santander", name: "Santander", initials: "Sa", toneClass: VERMELHO },
  { code: "bb", name: "Banco do Brasil", initials: "BB", toneClass: LIMA },
  { code: "caixa", name: "Caixa", initials: "Cx", toneClass: LARANJA },
  { code: "inter", name: "Banco Inter", initials: "In", toneClass: AMBAR },
  { code: "c6", name: "C6 Bank", initials: "C6", toneClass: GRAFITE },
  { code: "picpay", name: "PicPay", initials: "Pp", toneClass: LIMA },
  { code: "mercadopago", name: "Mercado Pago", initials: "MP", toneClass: AMBAR },
  { code: "pagbank", name: "PagBank", initials: "Pb", toneClass: LIMA },
  { code: "neon", name: "Neon", initials: "Ne", toneClass: GRAFITE },
  { code: "sicredi", name: "Sicredi", initials: "Si", toneClass: LIMA },
  { code: "sicoob", name: "Sicoob", initials: "Sc", toneClass: GRAFITE },
  { code: "btg", name: "BTG Pactual", initials: "BT", toneClass: GRAFITE },
  { code: "xp", name: "XP", initials: "XP", toneClass: GRAFITE },
  { code: OTHER_BANK, name: "Outro banco", initials: "··", toneClass: ROXO },
];

export function findBank(code: string): Bank | undefined {
  return BANKS.find((bank) => bank.code === code);
}

// What a sent file says about its account or card, as it is saved with the file.
export interface UploadFacts {
  readonly id: string;
  readonly bank_code: string;
  readonly kind: string;
  readonly created_at: string;
  readonly closing_balance: number | null;
  readonly balance_date: string | null;
  readonly invoice_total: number | null;
  readonly due_date: string | null;
  readonly card_limit: number | null;
  readonly card_name: string | null;
  readonly card_last_digits: string | null;
}

export interface BankCard {
  // The invoice file these facts were read from.
  readonly uploadId: string;
  readonly name: string;
  readonly lastDigits: string | null;
  readonly limit: number | null;
  readonly invoiceTotal: number | null;
  readonly dueDate: string | null;
}

export interface ConnectedBank extends Bank {
  // The balance left in the account on the newest statement that shows one; zero without one.
  readonly balance: number;
  readonly balanceDate: string | null;
  // True when an account statement was sent for this bank.
  readonly hasAccount: boolean;
  // The card of the newest invoice sent for this bank, when there is one.
  readonly card: BankCard | null;
}

function newest(
  uploads: ReadonlyArray<UploadFacts>,
  dateOf: (upload: UploadFacts) => string | null,
): UploadFacts | undefined {
  const keyOf = (upload: UploadFacts): string =>
    `${dateOf(upload) ?? upload.created_at.slice(0, 10)}|${upload.created_at}`;
  return uploads.toSorted((first, second) => keyOf(second).localeCompare(keyOf(first))).at(0);
}

function cardOf(bank: Bank, invoice: UploadFacts | undefined): BankCard | null {
  if (invoice === undefined) {
    return null;
  }
  return {
    uploadId: invoice.id,
    name: invoice.card_name ?? `Cartão ${bank.name}`,
    lastDigits: invoice.card_last_digits,
    limit: invoice.card_limit,
    invoiceTotal: invoice.invoice_total,
    dueDate: invoice.due_date,
  };
}

function order(code: string): number {
  const index = BANKS.findIndex((bank) => bank.code === code);
  return index === -1 ? BANKS.length : index;
}

// The banks of an account: one for each bank that has a file sent, with the balance of its newest
// account statement and the card of its newest invoice.
export function connectedBanks(uploads: ReadonlyArray<UploadFacts>): Array<ConnectedBank> {
  const codes = [...new Set(uploads.map((upload) => upload.bank_code))];
  return codes
    .toSorted((first, second) => order(first) - order(second))
    .map((code): ConnectedBank => {
      const bank = findBank(code) ?? { code, name: code, initials: "··", toneClass: ROXO };
      const own = uploads.filter((upload) => upload.bank_code === code);
      const statements = own.filter((upload) => upload.kind === "conta");
      const withBalance = newest(
        statements.filter((upload) => upload.closing_balance !== null),
        (upload) => upload.balance_date,
      );
      const invoice = newest(
        own.filter((upload) => upload.kind === "fatura"),
        (upload) => upload.due_date,
      );
      return {
        code: bank.code,
        name: bank.name,
        initials: bank.initials,
        toneClass: bank.toneClass,
        balance: withBalance?.closing_balance ?? 0,
        balanceDate: withBalance?.balance_date ?? null,
        hasAccount: statements.length > 0,
        card: cardOf(bank, invoice),
      };
    });
}
