// Brazilian mobile numbers for sign-in by SMS: DDD + 9 digits, sent as +55.
const COUNTRY = "55";
const LOCAL_DIGITS = 11;

function localDigits(text: string): string {
  const digits = text.replaceAll(/\D/gu, "");
  if (digits.length === LOCAL_DIGITS + COUNTRY.length && digits.startsWith(COUNTRY)) {
    return digits.slice(COUNTRY.length);
  }
  return digits;
}

// Returns the number as +55DDDNNNNNNNNN, or null when it is not a mobile number with DDD.
export function toSmsNumber(text: string): string | null {
  const digits = localDigits(text);
  if (digits.length !== LOCAL_DIGITS || digits.charAt(2) !== "9" || digits.startsWith("0")) {
    return null;
  }
  return `+${COUNTRY}${digits}`;
}

// Shows a stored number as (11) 98765-4321; anything else is returned unchanged.
export function formatPhone(text: string): string {
  const digits = localDigits(text);
  if (digits.length !== LOCAL_DIGITS) {
    return text;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

// While no SMS provider is connected, a phone account signs in with a password under an
// address built from the number; nothing is ever sent to it.
const ACCOUNT_DOMAIN = "@celular.prumo.local";
export const MIN_PASSWORD_LENGTH = 6;

// Takes the +55DDDNNNNNNNNN form from toSmsNumber.
export function toAccountEmail(number: string): string {
  return `${number.replaceAll(/\D/gu, "")}${ACCOUNT_DOMAIN}`;
}

export function isPasswordValid(password: string): boolean {
  return password.length >= MIN_PASSWORD_LENGTH;
}

// The line under the name in Perfil: the e-mail when there is one, else the phone.
export function accountContact(email: string | undefined, phone: string | undefined): string {
  if (email?.endsWith(ACCOUNT_DOMAIN) === true) {
    return formatPhone(email.slice(0, -ACCOUNT_DOMAIN.length));
  }
  if (email !== undefined && email !== "") {
    return email;
  }
  if (phone !== undefined && phone !== "") {
    return formatPhone(phone);
  }
  return "";
}
