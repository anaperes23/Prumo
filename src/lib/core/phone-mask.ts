import { onlyDigits } from "@/lib/core/cpf";

// Celular brasileiro com DDD, guardado como +55DDDNNNNNNNNN.
const LOCAL_LENGTH = 11;

export function toE164(text: string): string | null {
  let digits = onlyDigits(text);
  if (digits.length === LOCAL_LENGTH + 2 && digits.startsWith("55")) {
    digits = digits.slice(2);
  }
  if (digits.length !== LOCAL_LENGTH || digits.charAt(2) !== "9" || digits.startsWith("0")) {
    return null;
  }
  return `+55${digits}`;
}

export function maskPhone(text: string): string {
  const digits = onlyDigits(text).slice(0, LOCAL_LENGTH);
  if (digits.length <= 2) {
    return digits === "" ? "" : `(${digits}`;
  }
  if (digits.length <= 7) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

// "+55 11 9●●●●-4321": só DDD e os 4 últimos.
export function hidePhone(e164: string): string {
  const digits = e164.replace(/^\+55/u, "");
  if (digits.length !== LOCAL_LENGTH) {
    return e164;
  }
  return `+55 ${digits.slice(0, 2)} 9●●●●-${digits.slice(7)}`;
}

// "an●●●@gmail.com"
export function hideEmail(email: string): string {
  const [name = "", domain = ""] = email.split("@");
  if (domain === "") {
    return email;
  }
  return `${name.slice(0, 2)}●●●@${domain}`;
}
