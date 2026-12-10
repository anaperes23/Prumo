// Passos do onboarding, um por tela, como no design (8 passos com o banco).
export const ONBOARDING_STEPS = [
  "nome",
  "cpf",
  "email",
  "celular",
  "senha",
  "termos",
  "agente",
  "banco",
] as const;

export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export function stepNumber(step: OnboardingStep): number {
  return ONBOARDING_STEPS.indexOf(step) + 1;
}

export interface ProfileFacts {
  readonly displayName: string | null;
  readonly hasCpf: boolean;
  readonly phone: string | null;
  readonly acceptedTerms: boolean;
  readonly agent: string | null;
  readonly completed: boolean;
}

// Primeiro passo que falta para quem já tem login (contas antigas também passam por aqui).
export function nextSignedInStep(facts: ProfileFacts): OnboardingStep | null {
  if (facts.completed) {
    return null;
  }
  if (facts.displayName === null) {
    return "nome";
  }
  if (!facts.hasCpf) {
    return "cpf";
  }
  if (facts.phone === null) {
    return "celular";
  }
  if (!facts.acceptedTerms) {
    return "termos";
  }
  if (facts.agent === null) {
    return "agente";
  }
  return "banco";
}

export function isValidName(name: string): boolean {
  const trimmed = name.trim();
  return trimmed.length >= 2 && trimmed.length <= 60;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/u.test(email.trim());
}

export const MIN_PASSWORD = 8;

export type PasswordStrength = "fraca" | "media" | "forte";

export function passwordStrength(password: string): PasswordStrength {
  if (password.length < MIN_PASSWORD) {
    return "fraca";
  }
  const kinds = [/[a-z]/u, /[A-Z]/u, /\d/u, /[^A-Za-z0-9]/u].filter((pattern) =>
    pattern.test(password),
  ).length;
  return kinds >= 3 && password.length >= 10 ? "forte" : "media";
}

// Versões dos textos aceitos; mudar a versão pede um novo aceite.
export const TERMS_VERSION = "2026-12-10";
