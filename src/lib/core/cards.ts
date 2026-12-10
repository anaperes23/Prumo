import { addDays, addMonths, monthOf } from "@/lib/core/dates";

export interface CardTransaction {
  readonly localDate: string;
  // Positivo = compra, negativo = pagamento ou estorno.
  readonly amountCents: number;
  readonly status: string;
  readonly billId: string | null;
  readonly isCardPayment: boolean;
  readonly installmentNumber: number | null;
  readonly totalInstallments: number | null;
}

export interface Bill {
  readonly id: string;
  readonly dueDate: string;
  readonly closingDate: string | null;
  readonly totalCents: number;
}

export type BillStatus = "aberta" | "fechada" | "paga" | "atrasada";

// Fechamento costuma ser 7 dias antes do vencimento; o Open Finance não informa o dia.
const DAYS_BEFORE_DUE = 7;

export function inferClosingDate(bill: Bill): string {
  return bill.closingDate ?? addDays(bill.dueDate, -DAYS_BEFORE_DUE);
}

export function lastClosedBill(bills: ReadonlyArray<Bill>, today: string): Bill | null {
  const closed = bills
    .filter((bill) => inferClosingDate(bill) <= today)
    .toSorted((a, b) => b.dueDate.localeCompare(a.dueDate));
  return closed[0] ?? null;
}

// Fatura aberta: compras e estornos depois do último fechamento (ou sem fatura ainda).
export function openBillCents(
  transactions: ReadonlyArray<CardTransaction>,
  bills: ReadonlyArray<Bill>,
  today: string,
): number {
  const last = lastClosedBill(bills, today);
  const from = last === null ? null : inferClosingDate(last);
  const closedIds = new Set(
    bills.flatMap((bill) => (inferClosingDate(bill) <= today ? [bill.id] : [])),
  );
  return transactions
    .filter((tx) => !tx.isCardPayment)
    .filter((tx) =>
      tx.billId === null ? from === null || tx.localDate > from : !closedIds.has(tx.billId),
    )
    .reduce((sum, tx) => sum + tx.amountCents, 0);
}

// Próximo fechamento e vencimento, um mês depois da última fatura conhecida.
export interface NextDates {
  readonly closing: string | null;
  readonly due: string | null;
}

export function nextDates(
  bills: ReadonlyArray<Bill>,
  today: string,
  dueDate: string | null,
): NextDates {
  const last = lastClosedBill(bills, today);
  if (last === null) {
    return { closing: dueDate === null ? null : addDays(dueDate, -DAYS_BEFORE_DUE), due: dueDate };
  }
  const due = shiftMonth(last.dueDate, 1);
  return { closing: addDays(due, -DAYS_BEFORE_DUE), due };
}

function shiftMonth(isoDate: string, months: number): string {
  const month = addMonths(monthOf(isoDate), months);
  const day = isoDate.slice(8, 10);
  const [year, m] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year ?? 1970, m ?? 1, 0)).getUTCDate();
  return `${month}-${String(Math.min(Number(day), lastDay)).padStart(2, "0")}`;
}

// Regra da Pluggy: a fatura N está paga quando os pagamentos lançados até o fechamento seguinte cobrem o total.
export function billStatus(
  bill: Bill,
  payments: ReadonlyArray<CardTransaction>,
  today: string,
): BillStatus {
  const closing = inferClosingDate(bill);
  if (closing > today) {
    return "aberta";
  }
  const paid = payments
    .filter(
      (tx) =>
        tx.isCardPayment &&
        tx.localDate > closing &&
        tx.localDate <= addDays(bill.dueDate, DAYS_BEFORE_DUE * 4),
    )
    .reduce((sum, tx) => sum + Math.abs(tx.amountCents), 0);
  if (paid >= bill.totalCents) {
    return "paga";
  }
  return bill.dueDate < today ? "atrasada" : "fechada";
}

export interface LimitUsage {
  readonly usedCents: number;
  readonly availableCents: number;
  readonly ratio: number;
  readonly high: boolean;
}

const HIGH_USAGE = 0.8;

export function limitUsage(
  limitCents: number | null,
  usedCents: number | null,
  availableCents: number | null,
): LimitUsage | null {
  if (limitCents === null || limitCents <= 0) {
    return null;
  }
  const used = usedCents ?? limitCents - (availableCents ?? limitCents);
  const available = availableCents ?? limitCents - used;
  const ratio = Math.min(1, Math.max(0, used / limitCents));
  return { usedCents: used, availableCents: available, ratio, high: ratio > HIGH_USAGE };
}

export interface FutureMonth {
  readonly month: string;
  readonly cents: number;
}

// Parcelas que ainda vão cair: para cada compra parcelada, uma parcela por mês até a última.
export function futureInstallments(
  transactions: ReadonlyArray<CardTransaction>,
  currentMonth: string,
  months: number,
): ReadonlyArray<FutureMonth> {
  const totals = new Map<string, number>();
  const latest = new Map<string, CardTransaction>();
  for (const tx of transactions) {
    if (
      tx.installmentNumber === null ||
      tx.totalInstallments === null ||
      tx.installmentNumber >= tx.totalInstallments
    ) {
      continue;
    }
    const key = `${String(tx.amountCents)}:${String(tx.totalInstallments)}:${addMonths(monthOf(tx.localDate), -(tx.installmentNumber - 1))}`;
    const seen = latest.get(key);
    if (seen === undefined || (seen.installmentNumber ?? 0) < tx.installmentNumber) {
      latest.set(key, tx);
    }
  }
  for (const tx of latest.values()) {
    const remaining = (tx.totalInstallments ?? 0) - (tx.installmentNumber ?? 0);
    for (let step = 1; step <= remaining; step++) {
      const month = addMonths(monthOf(tx.localDate), step);
      if (month > currentMonth && month <= addMonths(currentMonth, months)) {
        totals.set(month, (totals.get(month) ?? 0) + tx.amountCents);
      }
    }
  }
  return Array.from({ length: months }, (_, index) => {
    const month = addMonths(currentMonth, index + 1);
    return { month, cents: totals.get(month) ?? 0 };
  });
}

export interface BillToPay {
  readonly bill: Bill;
  readonly status: BillStatus;
}

// A fatura "do mês": a última que já fechou, enquanto não venceu ou enquanto não foi paga.
// Depois de fechar, as compras novas vão para a próxima fatura, que fica aberta e começa perto de zero.
export function billToPay(
  bills: ReadonlyArray<Bill>,
  payments: ReadonlyArray<CardTransaction>,
  today: string,
): BillToPay | null {
  const last = lastClosedBill(bills, today);
  if (last === null) {
    return null;
  }
  const status = billStatus(last, payments, today);
  if (last.dueDate < today && status === "paga") {
    return null;
  }
  return { bill: last, status };
}
