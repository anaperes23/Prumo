export type AssetKind = "Renda fixa" | "Ações" | "Fundos imobiliários" | "Fundos e ETFs" | "Cripto";

export interface Position {
  readonly id: string;
  readonly bankCode: string;
  readonly name: string;
  readonly detail: string;
  readonly kind: AssetKind;
  readonly invested: number;
  readonly current: number;
  readonly monthPercent: number;
}

export function positionResult(position: Position): number {
  return Math.round((position.current - position.invested) * 100) / 100;
}

export interface PortfolioSides {
  readonly best: Array<Position>;
  readonly worst: Array<Position>;
}

// Positions with a gain (largest first) apart from positions with a loss (largest loss first).
export function splitByResult(positions: ReadonlyArray<Position>): PortfolioSides {
  return {
    best: positions
      .filter((position) => positionResult(position) >= 0)
      .toSorted((first, second) => positionResult(second) - positionResult(first)),
    worst: positions
      .filter((position) => positionResult(position) < 0)
      .toSorted((first, second) => positionResult(first) - positionResult(second)),
  };
}

export interface PortfolioSummary {
  readonly invested: number;
  readonly current: number;
  readonly gains: number;
  readonly losses: number;
  readonly result: number;
  readonly resultPercent: number;
}

export function summarizePortfolio(positions: ReadonlyArray<Position>): PortfolioSummary {
  const results = positions.map((position) => positionResult(position));
  const invested = positions.reduce((total, position) => total + position.invested, 0);
  const current = positions.reduce((total, position) => total + position.current, 0);
  const gains = results.filter((value) => value > 0).reduce((total, value) => total + value, 0);
  const losses = results.filter((value) => value < 0).reduce((total, value) => total + value, 0);
  return {
    invested,
    current,
    gains,
    losses,
    result: gains + losses,
    resultPercent: invested > 0 ? ((current - invested) / invested) * 100 : 0,
  };
}

export interface MonthChange {
  readonly amount: number;
  readonly percent: number;
}

// What a position was worth a month ago: today's value ÷ (1 + the month's change).
function monthAgo(position: Position): number {
  return position.current / (1 + position.monthPercent / 100);
}

export function positionMonthGain(position: Position): number {
  return Math.round(position.current - monthAgo(position));
}

// How much the positions moved in the month, in reais and in percent of last month's value.
export function monthChange(positions: ReadonlyArray<Position>): MonthChange {
  const before = positions.reduce((total, position) => total + monthAgo(position), 0);
  const now = positions.reduce((total, position) => total + position.current, 0);
  return {
    amount: Math.round(now - before),
    percent: before > 0 ? ((now - before) / before) * 100 : 0,
  };
}

export interface KindShare {
  readonly kind: AssetKind;
  readonly current: number;
  readonly change: MonthChange;
}

// The portfolio split by kind of asset, largest first.
export function kindShares(positions: ReadonlyArray<Position>): Array<KindShare> {
  const kinds = [...new Set(positions.map((position) => position.kind))];
  return kinds
    .map((kind) => {
      const own = positions.filter((position) => position.kind === kind);
      return {
        kind,
        current: own.reduce((total, position) => total + position.current, 0),
        change: monthChange(own),
      };
    })
    .toSorted((first, second) => second.current - first.current);
}

// Positions that rose in the month (largest rise first) apart from the ones that fell.
export function splitByMonth(positions: ReadonlyArray<Position>): PortfolioSides {
  return {
    best: positions
      .filter((position) => position.monthPercent >= 0)
      .toSorted((first, second) => second.monthPercent - first.monthPercent),
    worst: positions
      .filter((position) => position.monthPercent < 0)
      .toSorted((first, second) => first.monthPercent - second.monthPercent),
  };
}
