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

export type InvestmentCategoryId =
  "renda_fixa" | "tesouro" | "fundos" | "renda_variavel" | "previdencia" | "outros";

export const INVESTMENT_CATEGORIES: ReadonlyArray<{
  readonly id: InvestmentCategoryId;
  readonly name: string;
}> = [
  { id: "renda_fixa", name: "Renda fixa" },
  { id: "tesouro", name: "Tesouro Direto" },
  { id: "fundos", name: "Fundos" },
  { id: "renda_variavel", name: "Renda variável" },
  { id: "previdencia", name: "Previdência" },
  { id: "outros", name: "Outros" },
];

const PENSION = new Set(["RETIREMENT", "PGBL", "VGBL", "PENSION"]);

// Categoria do mercado a partir do tipo e subtipo da Pluggy (Tesouro sai da renda fixa).
export function investmentCategory(
  type: string | null,
  subtype: string | null,
): InvestmentCategoryId {
  const kind = (type ?? "").toUpperCase();
  const sub = (subtype ?? "").toUpperCase();
  if (PENSION.has(sub) || kind === "SECURITY") {
    return "previdencia";
  }
  if (sub === "TREASURY") {
    return "tesouro";
  }
  if (kind === "FIXED_INCOME") {
    return "renda_fixa";
  }
  if (kind === "MUTUAL_FUND") {
    return "fundos";
  }
  if (kind === "EQUITY" || kind === "ETF") {
    return "renda_variavel";
  }
  return "outros";
}

export function investmentCategoryName(id: InvestmentCategoryId): string {
  return INVESTMENT_CATEGORIES.find((category) => category.id === id)?.name ?? "Outros";
}

const SUBTYPE_NAMES: ReadonlyMap<string, string> = new Map([
  ["STOCK", "Ações"],
  ["REAL_ESTATE_FUND", "Fundo imobiliário"],
  ["ETF", "ETF"],
  ["BDR", "BDR"],
  ["CDB", "CDB"],
  ["LCI", "LCI"],
  ["LCA", "LCA"],
  ["CRI", "CRI"],
  ["CRA", "CRA"],
  ["DEBENTURES", "Debênture"],
  ["TREASURY", "Tesouro"],
  ["INVESTMENT_FUND", "Fundo de investimento"],
]);

export function investmentSubtypeName(subtype: string | null): string | null {
  return subtype === null ? null : (SUBTYPE_NAMES.get(subtype.toUpperCase()) ?? null);
}

export interface DailyResult {
  readonly date: string;
  // Dia anterior com foto da carteira (fim de semana e feriado não têm).
  readonly previousDate: string;
  // Rendimento do dia: valor de hoje − valor do dia anterior − aportes + resgates do dia.
  readonly deltaCents: number;
  // Soma dos rendimentos desde o primeiro dia da lista até este.
  readonly accumulatedCents: number;
}

// Histórico dia a dia (sempre contra o D-1): ontem +300 e hoje −100 dão 200 acumulados hoje.
// Volta do mais recente para o mais antigo, só os dias a partir de `fromDate`.
export function dailyResults(
  points: ReadonlyArray<DailyPoint>,
  todayCents: number,
  today: string,
  fromDate: string,
): ReadonlyArray<DailyResult> {
  const series = [
    ...points.filter((point) => point.date < today).toSorted((a, b) => a.date.localeCompare(b.date)),
    // Hoje vale o valor ao vivo, com os aportes que a foto de hoje já viu.
    {
      date: today,
      grossCents: todayCents,
      flowsCents: points.find((point) => point.date === today)?.flowsCents ?? 0,
    },
  ];
  const results: Array<DailyResult> = [];
  let accumulated = 0;
  for (let index = 1; index < series.length; index++) {
    const previous = series[index - 1];
    const current = series[index];
    if (previous === undefined || current === undefined || current.date < fromDate) {
      continue;
    }
    const delta = current.grossCents - previous.grossCents - current.flowsCents;
    accumulated += delta;
    results.push({
      date: current.date,
      previousDate: previous.date,
      deltaCents: delta,
      accumulatedCents: accumulated,
    });
  }
  return results.toReversed();
}
