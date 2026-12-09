export type PaymentMethod = "Crédito" | "Débito" | "Pix";
// Where an entry was read from: the account statement, the card invoice, or a note the person made.
export type EntrySource = "conta" | "fatura" | "anotado";

export interface Transaction {
  readonly id: string;
  readonly bankCode: string;
  readonly date: string;
  readonly time: string;
  readonly merchant: string;
  readonly description: string;
  readonly category: string;
  readonly amount: number;
  readonly kind: "gasto" | "entrada";
  readonly method: PaymentMethod;
  readonly source: EntrySource;
  readonly installments: number;
  readonly recurring: boolean;
  // The sent file this entry was read from; absent on entries the person wrote down.
  readonly uploadId?: string;
}
