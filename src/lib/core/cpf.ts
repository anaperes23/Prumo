// CPF: só dígitos, validação pelos dígitos verificadores e máscara de exibição.
const CPF_LENGTH = 11;

export function onlyDigits(text: string): string {
  return text.replaceAll(/\D/gu, "");
}

function checkDigit(digits: ReadonlyArray<number>, weightStart: number): number {
  let sum = 0;
  digits.forEach((digit, index) => {
    sum += digit * (weightStart - index);
  });
  const rest = (sum * 10) % 11;
  return rest === 10 ? 0 : rest;
}

export function isValidCpf(text: string): boolean {
  const cpf = onlyDigits(text);
  if (cpf.length !== CPF_LENGTH || /^(\d)\1{10}$/u.test(cpf)) {
    return false;
  }
  const digits = Array.from(cpf, Number);
  const first = checkDigit(digits.slice(0, 9), 10);
  const second = checkDigit(digits.slice(0, 10), 11);
  return first === digits[9] && second === digits[10];
}

// Máscara enquanto digita: 000.000.000-00.
export function maskCpf(text: string): string {
  const cpf = onlyDigits(text).slice(0, CPF_LENGTH);
  const parts = [cpf.slice(0, 3), cpf.slice(3, 6), cpf.slice(6, 9)].filter((part) => part !== "");
  const head = parts.join(".");
  const tail = cpf.slice(9);
  return tail === "" ? head : `${head}-${tail}`;
}
