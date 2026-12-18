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
  // Fechamento deduzido da última compra da fatura: compras sem fatura no mesmo dia são da aberta.
  readonly closingFromPurchases?: boolean;
}

// aberta: recebendo compras. fechada: já fechou e ainda não venceu, sem pagamento visto.
// paga: apareceu qualquer pagamento da fatura (total, parcial, entrada ou parcelamento).
// atrasada: já venceu e não apareceu nenhum pagamento nos dados.
export type BillStatus = "aberta" | "fechada" | "paga" | "atrasada";

// Fechamento costuma ser 7 dias antes do vencimento; o Open Finance não informa o dia.
const DAYS_BEFORE_DUE = 7;
const MS_PER_DAY = 86_400_000;

// Muitos bancos (ex.: Bradesco) não mandam a data de fechamento. A última compra que entrou na
// fatura mostra o fechamento real melhor que "vencimento menos 7 dias".
export function withClosingDates(
  bills: ReadonlyArray<Bill>,
  transactions: ReadonlyArray<CardTransaction>,
): ReadonlyArray<Bill> {
  return bills.map((bill) => {
    if (bill.closingDate !== null) {
      return bill;
    }
    const last = transactions
      .filter((tx) => tx.billId === bill.id && !tx.isCardPayment && tx.localDate <= bill.dueDate)
      .reduce<string | null>(
        (latest, tx) => (latest === null || tx.localDate > latest ? tx.localDate : latest),
        null,
      );
    return last === null ? bill : { ...bill, closingDate: last, closingFromPurchases: true };
  });
}

// Parcelas que ainda vão entrar na fatura aberta: o banco só manda a parcela seguinte quando a
// fatura fecha, então a próxima de cada compra parcelada da última fatura fechada é prevista aqui.
// Se a parcela seguinte já veio (alguns bancos mandam com data futura), não conta de novo.
export function expectedInstallmentsCents(
  transactions: ReadonlyArray<CardTransaction>,
  bills: ReadonlyArray<Bill>,
  today: string,
): number {
  const last = lastClosedBill(bills, today);
  if (last === null) {
    return 0;
  }
  // Parcelas fora da última fatura: as anteriores (para confirmar o padrão) e as seguintes que
  // alguns bancos já mandam (Bradesco como pendente, Itaú com data futura).
  const seen = new Set(
    transactions.flatMap((tx) =>
      tx.billId === last.id || tx.installmentNumber === null
        ? []
        : [installmentKey(tx.description, tx.installmentNumber, tx.totalInstallments)],
    ),
  );
  return transactions
    .filter(
      (tx) =>
        tx.billId === last.id &&
        isBillCharge(tx) &&
        tx.amountCents > 0 &&
        tx.installmentNumber !== null &&
        tx.totalInstallments !== null &&
        tx.installmentNumber < tx.totalInstallments &&
        // Conservador: só prevê compra que já veio parcelada em pelo menos 2 faturas seguidas.
        seen.has(installmentKey(tx.description, tx.installmentNumber - 1, tx.totalInstallments)) &&
        !seen.has(installmentKey(tx.description, tx.installmentNumber + 1, tx.totalInstallments)),
    )
    .reduce((sum, tx) => sum + tx.amountCents, 0);
}

// Mesma compra parcelada: descrição sem o "03/06" do fim, número da parcela e total de parcelas.
function installmentKey(
  description: string | undefined,
  installment: number,
  total: number | null,
): string {
  const name = (description ?? "")
    .replace(/\s*\d{1,2}\/\d{1,2}\s*$/u, "")
    .trim()
    .toLowerCase();
  return `${name}:${String(installment)}:${String(total)}`;
}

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
// Parcelas futuras chegam com data futura (ex.: parcela de outubro do ano que vem): só entra o que
// cai até o próximo fechamento (`until`), o resto é de faturas futuras.
export function openBillCents(
  transactions: ReadonlyArray<CardTransaction>,
  bills: ReadonlyArray<Bill>,
  today: string,
  until: string | null = null,
): number {
  const last = lastClosedBill(bills, today);
  const from = last === null ? null : inferClosingDate(last);
  const sameDayOpen = last?.closingFromPurchases === true;
  const closedIds = new Set(
    bills.flatMap((bill) => (inferClosingDate(bill) <= today ? [bill.id] : [])),
  );
  return transactions
    .filter(
      (tx) =>
        isBillCharge(tx) &&
        (until === null || tx.localDate <= until) &&
        (tx.billId === null
          ? from === null || tx.localDate > from || (sameDayOpen && tx.localDate === from)
          : !closedIds.has(tx.billId)),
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
  // Mesma distância entre fechamento e vencimento da última fatura (cada banco tem a sua).
  const gap = Math.round(
    (Date.parse(last.dueDate) - Date.parse(inferClosingDate(last))) / MS_PER_DAY,
  );
  const due = shiftMonth(last.dueDate, 1);
  return { closing: addDays(due, -gap), due };
}

function shiftMonth(isoDate: string, months: number): string {
  const month = addMonths(monthOf(isoDate), months);
  const day = isoDate.slice(8, 10);
  const [year, m] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year ?? 1970, m ?? 1, 0)).getUTCDate();
  return `${month}-${String(Math.min(Number(day), lastDay)).padStart(2, "0")}`;
}

// Créditos no cartão que são pagamento da fatura, com os nomes que os bancos usam:
// "pagamento", "VL FAT", "PG ENT", "crédito por parcelamento", "quitação", "entrada".
const PAYMENT_WORDS = /pag|parcel|quit|entrada|\bfat|\bpg\b|cr[eé]dito/iu;

export function isBillPayment(tx: CardTransaction): boolean {
  return tx.amountCents < 0 && (tx.isCardPayment || PAYMENT_WORDS.test(tx.description ?? ""));
}

// O que soma na fatura: tudo menos pagamento. A Pluggy marca as parcelas de "Parcelamento de
// Fatura" (valor positivo, ex.: Nubank) como pagamento de cartão, mas elas são cobradas na fatura.
// E o "Crédito de parcelamento" (negativo) abate a fatura que foi parcelada, não a aberta.
export function isBillCharge(tx: CardTransaction): boolean {
  return !isBillPayment(tx) && !(tx.isCardPayment && tx.amountCents <= 0);
}

// Situação de uma fatura que já fechou. Qualquer pagamento visível entre o fechamento e as semanas
// depois do vencimento deixa a fatura paga, mesmo parcial ou parcelada.
export function billStatus(
  bill: Bill,
  payments: ReadonlyArray<CardTransaction>,
  today: string,
): BillStatus {
  const closing = inferClosingDate(bill);
  if (closing > today) {
    return "aberta";
  }
  if (bill.paid === true || bill.totalCents <= 0) {
    return "paga";
  }
  const limit = addDays(bill.dueDate, DAYS_BEFORE_DUE * 4);
  const paid = payments.some(
    (tx) => isBillPayment(tx) && tx.localDate > closing && tx.localDate <= limit,
  );
  if (paid) {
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

// Fatura (mês do vencimento) em que cai um lançamento: a do primeiro fechamento no dia ou depois.
// `closing` é um fechamento conhecido do cartão; o dia dele se repete todo mês.
export function billMonthFor(date: string, closing: string): string {
  const closingDay = Number(closing.slice(8, 10));
  const day = Number(date.slice(8, 10));
  const closingMonth = day <= closingDay ? monthOf(date) : addMonths(monthOf(date), 1);
  const due = addDays(`${closingMonth}-${String(closingDay).padStart(2, "0")}`, DAYS_BEFORE_DUE);
  return monthOf(due);
}

// Próximas faturas a partir das parcelas que o banco já mandou com data futura.
// Sem essas parcelas, projeta a partir das parcelas já lançadas (futureInstallments).
export function upcomingBills(
  upcoming: ReadonlyArray<CardTransaction>,
  known: ReadonlyArray<CardTransaction>,
  closing: string | null,
  currentMonth: string,
  months: number,
): ReadonlyArray<FutureMonth> {
  const future = upcoming.filter((tx) => isBillCharge(tx));
  if (future.length === 0 || closing === null) {
    return futureInstallments(known, currentMonth, months);
  }
  const nextDue = billMonthFor(closing, closing);
  const totals = new Map<string, number>();
  for (const tx of future) {
    const month = billMonthFor(tx.localDate, closing);
    if (month > nextDue && month <= addMonths(nextDue, months)) {
      totals.set(month, (totals.get(month) ?? 0) + tx.amountCents);
    }
  }
  return Array.from({ length: months }, (_, index) => {
    const month = addMonths(nextDue, index + 1);
    return { month, cents: totals.get(month) ?? 0 };
  });
}
