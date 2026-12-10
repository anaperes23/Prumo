import { addDays } from "@/lib/core/dates";

// Rentabilidade entre A e B descontando o dinheiro que entrou (+) ou saiu (−):
// (V_B − V_A − fluxos) / (V_A + aportes). Null quando não há base para comparar.
export function periodReturn(
  startCents: number,
  endCents: number,
  flowsCents: number,
): number | null {
  const contributions = Math.max(0, flowsCents);
  const base = startCents + contributions;
  if (base <= 0) {
    return null;
  }
  return (endCents - startCents - flowsCents) / base;
}

export interface DailyPoint {
  readonly date: string;
  readonly grossCents: number;
  // Aportes − resgates naquele dia.
  readonly flowsCents: number;
}

// Encadeia as rentabilidades diárias (retorno ponderado pelo tempo) entre a primeira e a última data.
export function chainedReturn(points: ReadonlyArray<DailyPoint>): number | null {
  const sorted = points.toSorted((a, b) => a.date.localeCompare(b.date));
  if (sorted.length < 2) {
    return null;
  }
  let growth = 1;
  for (let index = 1; index < sorted.length; index++) {
    const previous = sorted[index - 1];
    const current = sorted[index];
    if (previous === undefined || current === undefined) {
      continue;
    }
    const day = periodReturn(previous.grossCents, current.grossCents, current.flowsCents);
    if (day !== null) {
      growth *= 1 + day;
    }
  }
  return growth - 1;
}

export type Period = "1D" | "1M" | "6M" | "12M";

export const PERIOD_DAYS: Readonly<Record<Period, number>> = {
  "1D": 1,
  "1M": 30,
  "6M": 182,
  "12M": 365,
};

export interface PeriodChange {
  readonly fromDate: string | null;
  readonly fromCents: number | null;
  readonly deltaCents: number | null;
  readonly ratio: number | null;
}

// Variação no período: valor de hoje contra o snapshot oficial mais próximo do início.
export function changeForPeriod(
  points: ReadonlyArray<DailyPoint>,
  todayCents: number,
  today: string,
  period: Period,
): PeriodChange {
  const start = addDays(today, -PERIOD_DAYS[period]);
  const history = points
    .filter((point) => point.date < today)
    .toSorted((a, b) => a.date.localeCompare(b.date));
  const startPoint =
    history.findLast((point) => point.date <= start) ??
    (period === "1D" ? history.at(-1) : history[0]);
  if (startPoint === undefined) {
    return { fromDate: null, fromCents: null, deltaCents: null, ratio: null };
  }
  const window = [
    ...history.filter((point) => point.date >= startPoint.date),
    { date: today, grossCents: todayCents, flowsCents: 0 },
  ];
  const flows = window
    .filter((point) => point.date > startPoint.date)
    .reduce((sum, point) => sum + point.flowsCents, 0);
  return {
    fromDate: startPoint.date,
    fromCents: startPoint.grossCents,
    deltaCents: todayCents - startPoint.grossCents - flows,
    ratio:
      period === "1D"
        ? periodReturn(startPoint.grossCents, todayCents, flows)
        : chainedReturn(window),
  };
}

// CDI acumulado entre duas datas a partir das taxas diárias (% ao dia).
export function cdiAccumulated(
  rates: ReadonlyArray<{ readonly date: string; readonly ratePercent: number }>,
  fromDate: string,
  toDate: string,
): number | null {
  const inRange = rates.filter((rate) => rate.date > fromDate && rate.date <= toDate);
  if (inRange.length === 0) {
    return null;
  }
  return inRange.reduce((growth, rate) => growth * (1 + rate.ratePercent / 100), 1) - 1;
}

// "110% do CDI", "IPCA + 5,5%", "12,4% a.a.".
export function describeRate(
  rate: number | null,
  rateType: string | null,
  fixedAnnualRate: number | null,
): string | null {
  const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
  if (rateType !== null && rate !== null) {
    const index = rateType.toUpperCase();
    if (index === "CDI" || index === "SELIC") {
      return `${number.format(rate)}% do ${index}`;
    }
    if (fixedAnnualRate !== null) {
      return `${index} + ${number.format(fixedAnnualRate)}%`;
    }
    return `${number.format(rate)}% ${index}`;
  }
  if (fixedAnnualRate !== null) {
    return `${number.format(fixedAnnualRate)}% a.a.`;
  }
  return null;
}

const TYPE_NAMES: ReadonlyMap<string, string> = new Map([
  ["FIXED_INCOME", "Renda fixa"],
  ["SECURITY", "Previdência"],
  ["MUTUAL_FUND", "Fundos"],
  ["EQUITY", "Renda variável"],
  ["ETF", "ETF"],
  ["COE", "COE"],
  ["OTHER", "Outros"],
]);

export function investmentTypeName(type: string | null): string {
  return type === null ? "Investimento" : (TYPE_NAMES.get(type) ?? "Investimento");
}

export type InvestmentClass =
  "renda_fixa" | "tesouro" | "fundos" | "renda_variavel" | "previdencia" | "outros";

export const INVESTMENT_CLASSES: ReadonlyArray<{
  readonly id: InvestmentClass;
  readonly name: string;
}> = [
  { id: "renda_fixa", name: "Renda fixa" },
  { id: "tesouro", name: "Tesouro Direto" },
  { id: "fundos", name: "Fundos" },
  { id: "renda_variavel", name: "Renda variável" },
  { id: "previdencia", name: "Previdência" },
  { id: "outros", name: "Outros" },
];

export function isInvestmentClass(value: string): value is InvestmentClass {
  return INVESTMENT_CLASSES.some((entry) => entry.id === value);
}

// Classe de mercado a partir do tipo e subtipo da Pluggy. Título público vira Tesouro Direto.
export function investmentClass(type: string | null, subtype: string | null): InvestmentClass {
  const sub = (subtype ?? "").toUpperCase();
  if (sub.includes("TREASURY") || sub === "TESOURO") {
    return "tesouro";
  }
  switch ((type ?? "").toUpperCase()) {
    case "FIXED_INCOME": {
      return "renda_fixa";
    }
    case "MUTUAL_FUND": {
      return "fundos";
    }
    case "EQUITY":
    case "ETF": {
      return "renda_variavel";
    }
    case "SECURITY": {
      return "previdencia";
    }
    default: {
      return "outros";
    }
  }
}

export interface ClassTotal<Item> {
  readonly id: InvestmentClass;
  readonly name: string;
  readonly cents: number;
  readonly share: number;
  readonly items: ReadonlyArray<Item>;
}

// Soma por classe, na ordem do design, só as classes que têm dinheiro.
export function groupByClass<
  Item extends {
    readonly type: string | null;
    readonly subtype: string | null;
    readonly gross_cents: number;
  },
>(items: ReadonlyArray<Item>): ReadonlyArray<ClassTotal<Item>> {
  const total = items.reduce((sum, item) => sum + item.gross_cents, 0);
  return INVESTMENT_CLASSES.flatMap((entry) => {
    const own = items
      .filter((item) => investmentClass(item.type, item.subtype) === entry.id)
      .toSorted((a, b) => b.gross_cents - a.gross_cents);
    if (own.length === 0) {
      return [];
    }
    const cents = own.reduce((sum, item) => sum + item.gross_cents, 0);
    return [
      { id: entry.id, name: entry.name, cents, share: total === 0 ? 0 : cents / total, items: own },
    ];
  });
}
