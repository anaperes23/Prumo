const MONEY = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const DECIMAL = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const AMOUNT = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const WHOLE = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const DAY = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" });
const SHORT_DAY = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short" });
const MONTH = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });
const MONTH_ONLY = new Intl.DateTimeFormat("pt-BR", { month: "long" });

export function formatMoney(value: number): string {
  return MONEY.format(value);
}

export function formatWhole(value: number): string {
  return WHOLE.format(value);
}

// Whole reais, for headlines: "R$ 1.240".
export function formatReais(value: number): string {
  return `R$ ${WHOLE.format(value)}`;
}

const WEEKDAY = new Intl.DateTimeFormat("pt-BR", { weekday: "short" });

// "sáb", "dom", "seg"…
export function formatWeekday(iso: string): string {
  return WEEKDAY.format(fromIsoDate(iso)).replace(".", "");
}

export function formatPercent(value: number): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${DECIMAL.format(value)}%`;
}

export function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${String(date.getFullYear())}-${month}-${day}`;
}

export function fromIsoDate(iso: string): Date {
  const [year = "1970", month = "01", day = "01"] = iso.split("-");
  return new Date(Number(year), Number(month) - 1, Number(day));
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatDay(iso: string): string {
  return capitalize(DAY.format(fromIsoDate(iso)));
}

// "5 de jan", without the full stop the abbreviation brings.
export function formatShortDay(iso: string): string {
  return SHORT_DAY.format(fromIsoDate(iso)).replace(".", "");
}

export function formatMonth(monthKey: string): string {
  return capitalize(MONTH.format(fromIsoDate(`${monthKey}-01`)));
}

export function formatMonthName(monthKey: string): string {
  return MONTH_ONLY.format(fromIsoDate(`${monthKey}-01`));
}

const SHORT_TIME = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const RATE = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});

export function formatDayTime(date: Date): string {
  return SHORT_TIME.format(date);
}

export function formatRate(value: number): string {
  return RATE.format(value);
}

export function formatDecimal(value: number): string {
  return DECIMAL.format(value);
}

// An amount as it is typed in a field, with cents and no currency sign ("1.250,90").
export function formatAmount(value: number): string {
  return AMOUNT.format(value);
}

// Reads an amount typed the Brazilian way ("1.250,90"); null when it is not a number.
export function parseMoney(text: string): number | null {
  const cleaned = text.trim().replaceAll(".", "").replace(",", ".");
  if (cleaned === "" || !/^\d+(?:\.\d+)?$/u.test(cleaned)) {
    return null;
  }
  return Number(cleaned);
}

// Reads an exchange rate typed with comma or dot ("5,42" or "5.42").
export function parseRate(text: string): number | null {
  const cleaned = text.trim().replace(",", ".");
  if (cleaned === "" || !/^\d+(?:\.\d+)?$/u.test(cleaned)) {
    return null;
  }
  return Number(cleaned);
}
