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
  readonly description?: string;
}

export interface Bill {
  readonly id: string;
  readonly dueDate: string;
  readonly closingDate: string | null;
  readonly totalCents: number;
  // O que o banco informa sobre o pagamento, quando informa.
  readonly paid?: boolean | null;
}

// "sem_confirmacao": já venceu e o Open Finance não mostrou o pagamento. Não dizemos "atrasada"
// porque muitas vezes o pagamento sai de outra conta ou chega com outro nome.
export type BillStatus = "aberta" | "fechada" | "paga" | "sem_confirmacao";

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
  if (bill.paid === true) {
    return "paga";
  }
  // Conta todo crédito no cartão depois do fechamento: além de "pagamento de fatura", os bancos
  // lançam o pagamento com outros nomes ("VL FAT", "PG ENT", "crédito por parcelamento").
  const window = payments.filter(
    (tx) =>
      tx.amountCents < 0 &&
      tx.localDate > closing &&
      tx.localDate <= addDays(bill.dueDate, DAYS_BEFORE_DUE * 4),
  );
  // Fatura parcelada conta como paga: a dívida virou parcelas nas próximas faturas.
  if (window.some((tx) => /parcelamento|parcelad/iu.test(tx.description ?? ""))) {
    return "paga";
  }
  const paid = payments
    .filter(
      (tx) =>
        tx.amountCents < 0 &&
        tx.localDate > closing &&
        tx.localDate <= addDays(bill.dueDate, DAYS_BEFORE_DUE * 4),
    )
    .reduce((sum, tx) => sum + Math.abs(tx.amountCents), 0);
  if (paid >= bill.totalCents) {
    return "paga";
  }
  return bill.dueDate < today ? "sem_confirmacao" : "fechada";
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

export interface CurrentBill {
  readonly cents: number;
  readonly closing: string | null;
  readonly due: string | null;
  readonly status: BillStatus;
}

// A fatura que importa hoje: a que já fechou e ainda vai vencer (sem pagamento), senão a aberta.
// Entre o fechamento e o vencimento a fatura aberta fica quase vazia, mas a conta a pagar é a fechada.
export function currentBill(
  bills: ReadonlyArray<Bill>,
  payments: ReadonlyArray<CardTransaction>,
  today: string,
  open: CurrentBill,
): CurrentBill {
  const pending = bills
    .flatMap((bill) => {
      if (inferClosingDate(bill) > today || bill.dueDate < today) {
        return [];
      }
      const status = billStatus(bill, payments, today);
      return status === "paga" ? [] : [{ bill, status }];
    })
    .toSorted((a, b) => a.bill.dueDate.localeCompare(b.bill.dueDate))[0];
  if (pending === undefined) {
    return open;
  }
  return {
    cents: pending.bill.totalCents,
    closing: inferClosingDate(pending.bill),
    due: pending.bill.dueDate,
    status: pending.status,
  };
}
