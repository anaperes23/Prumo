// The loan swap. Statements do not say what a loan costs, so no loan is known yet and the swap
// stays out of the app until a source for the person's own loan exists.

export interface Loan {
  readonly bankCode: string;
  readonly bankName: string;
  readonly kind: string;
  // Interest per month, in percent.
  readonly monthlyRate: number;
  // Total cost per year (CET), in percent.
  readonly yearlyCost: number;
  readonly balance: number;
  readonly installments: number;
}

// The person's loan, when one is known. No source brings one yet.
export function loanFor(): Loan | null {
  return null;
}

export interface Offer {
  readonly code: string;
  readonly name: string;
  readonly short: string;
  readonly monthlyRate: number;
  readonly yearlyCost: number;
  readonly commission: boolean;
}

export const OFFERS: ReadonlyArray<Offer> = [
  {
    code: "lume",
    name: "Fintech Lume",
    short: "Lume",
    monthlyRate: 3.9,
    yearlyCost: 62,
    commission: true,
  },
  {
    code: "raiz",
    name: "Cooperativa Raiz",
    short: "Raiz",
    monthlyRate: 2.9,
    yearlyCost: 44,
    commission: false,
  },
  {
    code: "ponte",
    name: "Banco Ponte",
    short: "Ponte",
    monthlyRate: 3.4,
    yearlyCost: 53,
    commission: true,
  },
];

// Fixed installment (Price table): balance × rate × (1 + rate)^n ÷ ((1 + rate)^n − 1), whole reais.
export function installmentFor(balance: number, monthlyRate: number, months: number): number {
  const rate = monthlyRate / 100;
  if (rate <= 0) {
    return Math.round(balance / months);
  }
  const growth = (1 + rate) ** months;
  return Math.round((balance * rate * growth) / (growth - 1));
}

export interface RankedOffer extends Offer {
  readonly installment: number;
  // Reais less per month than today's installment.
  readonly saving: number;
  // Reais less until the last installment.
  readonly totalSaving: number;
}

// Offers from the cheapest total cost to the most expensive. Commission never changes the order.
export function rankOffers(loan: Loan): Array<RankedOffer> {
  const current = installmentFor(loan.balance, loan.monthlyRate, loan.installments);
  return OFFERS.flatMap((offer): Array<RankedOffer> => {
    const installment = installmentFor(loan.balance, offer.monthlyRate, loan.installments);
    const saving = current - installment;
    if (saving <= 0) {
      return [];
    }
    return [
      {
        code: offer.code,
        name: offer.name,
        short: offer.short,
        monthlyRate: offer.monthlyRate,
        yearlyCost: offer.yearlyCost,
        commission: offer.commission,
        installment,
        saving,
        totalSaving: saving * loan.installments,
      },
    ];
  }).toSorted((first, second) => first.yearlyCost - second.yearlyCost);
}

export type SwapStage = "ofertas" | "pedido" | "aceito";

export interface SwapState {
  readonly offerCode: string | null;
  readonly openedAt: string | null;
  readonly acceptedAt: string | null;
}

export function swapStage(state: SwapState): SwapStage {
  if (state.offerCode === null || state.openedAt === null) {
    return "ofertas";
  }
  return state.acceptedAt === null ? "pedido" : "aceito";
}

const BUSINESS_DAYS = 5;
const SATURDAY = 6;

// The swap takes up to five business days from the day the request was opened.
export function swapDeadline(openedAt: Date): Date {
  const day = new Date(openedAt.getFullYear(), openedAt.getMonth(), openedAt.getDate());
  let left = BUSINESS_DAYS;
  while (left > 0) {
    day.setDate(day.getDate() + 1);
    if (day.getDay() !== 0 && day.getDay() !== SATURDAY) {
      left -= 1;
    }
  }
  return day;
}
