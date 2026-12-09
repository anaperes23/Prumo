export type SecretaryCode = "nick" | "julia";
export type Identity = "homem" | "mulher" | "nao_informar";

export interface Secretary {
  readonly code: SecretaryCode;
  readonly name: string;
  // "seu assistente virtual" / "sua assistente virtual"
  readonly role: string;
}

// What each one says the first time, on the screen where the person meets them.
export function greeting(code: SecretaryCode): string {
  return code === "nick"
    ? "Oi, eu sou o Nick. Te aviso antes de o dinheiro apertar, sempre com a conta em reais."
    : "Oi, eu sou a Júlia. Te mostro onde dá para poupar, sem sermão e com o valor em reais.";
}

// "o Nick" / "a Júlia"
export function withArticle(code: SecretaryCode): string {
  return code === "nick" ? "o Nick" : "a Júlia";
}

// "ao Nick" / "à Júlia"
export function toSecretary(code: SecretaryCode): string {
  return code === "nick" ? "ao Nick" : "à Júlia";
}

// "do Nick" / "da Júlia"
export function ofSecretary(code: SecretaryCode): string {
  return code === "nick" ? "do Nick" : "da Júlia";
}

export const SECRETARIES: Readonly<Record<SecretaryCode, Secretary>> = {
  nick: { code: "nick", name: "Nick", role: "seu assistente virtual" },
  julia: { code: "julia", name: "Júlia", role: "sua assistente virtual" },
};

// Men get Nick and women get Julia; whoever prefers not to say chooses.
export function secretaryFor(identity: Identity): SecretaryCode | null {
  if (identity === "homem") {
    return "nick";
  }
  if (identity === "mulher") {
    return "julia";
  }
  return null;
}

export function readSecretary(code: string | null): Secretary {
  return code === "nick" ? SECRETARIES.nick : SECRETARIES.julia;
}

export function otherSecretary(code: SecretaryCode): SecretaryCode {
  return code === "nick" ? "julia" : "nick";
}

const DIGITS_WITH_AREA = 11;

// Brazilian mobile number with area code: 11 digits, the third one a 9.
export function isMobileNumber(text: string): boolean {
  const digits = text.replaceAll(/\D/gu, "");
  return digits.length === DIGITS_WITH_AREA && digits.charAt(2) === "9";
}
