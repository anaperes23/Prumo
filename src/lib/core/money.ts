// Valores do Prumo são centavos inteiros. Estas funções convertem e escrevem em pt-BR.
const MONEY = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const PERCENT = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const HIDDEN_VALUE = "R$ •••••";

export function toCents(reais: number): number {
  return Math.round(reais * 100);
}

export function formatCents(cents: number): string {
  return MONEY.format(cents / 100).replaceAll("\u00A0", " ");
}

// Valor que obedece ao olho fechado.
export function showCents(cents: number, hidden: boolean): string {
  return hidden ? HIDDEN_VALUE : formatCents(cents);
}

// "+0,16%" ou "−0,35%"; a fração entra como 0,0016.
export function formatRatio(ratio: number): string {
  const percent = ratio * 100;
  const sign = percent > 0 ? "+" : percent < 0 ? "−" : "";
  return `${sign}${PERCENT.format(Math.abs(percent))}%`;
}

export function formatSignedCents(cents: number): string {
  const sign = cents > 0 ? "+" : cents < 0 ? "−" : "";
  return `${sign}${formatCents(Math.abs(cents))}`;
}

// Lê um valor digitado ("1.250,90" ou "30") em centavos; null quando não é número.
export function parseCents(text: string): number | null {
  const cleaned = text
    .trim()
    .replace(/^R\$\s*/u, "")
    .replaceAll(".", "")
    .replace(",", ".");
  if (cleaned === "" || !/^\d+(?:\.\d{1,2})?$/u.test(cleaned)) {
    return null;
  }
  return toCents(Number(cleaned));
}
