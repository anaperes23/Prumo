// Datas do Prumo: o dia de cada fato é o dia em São Paulo, gravado como "AAAA-MM-DD".
const ZONE = "America/Sao_Paulo";
const DAY_MS = 86_400_000;

const PARTS = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

// "2026-12-09T23:30:00Z" vira "2026-12-09" (20h30 em São Paulo).
export function saoPauloDate(instant: Date): string {
  return PARTS.format(instant);
}

export function todayInSaoPaulo(now: Date = new Date()): string {
  return saoPauloDate(now);
}

export function monthOf(isoDate: string): string {
  return isoDate.slice(0, 7);
}

export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const base = Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1);
  return new Date(base + days * DAY_MS).toISOString().slice(0, 10);
}

export function addMonths(monthKey: string, months: number): string {
  const [year, month] = monthKey.split("-").map(Number);
  const index = (year ?? 1970) * 12 + ((month ?? 1) - 1) + months;
  const nextYear = Math.floor(index / 12);
  const nextMonth = (index % 12) + 1;
  return `${String(nextYear)}-${String(nextMonth).padStart(2, "0")}`;
}

export function daysBetween(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const to = Date.parse(`${toIso}T00:00:00Z`);
  return Math.round((to - from) / DAY_MS);
}

// O mesmo dia do mês anterior, limitado ao último dia daquele mês.
export function sameDayPreviousMonth(isoDate: string): string {
  const previous = addMonths(monthOf(isoDate), -1);
  const day = Number(isoDate.slice(8, 10));
  const [year, month] = previous.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year ?? 1970, month ?? 1, 0)).getUTCDate();
  return `${previous}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
}
