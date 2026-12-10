// ID Prumo: PRM-XXXX-XXXX, com letras e números sem 0, O, 1 e I.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const BODY_LENGTH = 8;

// Aceita o ID com ou sem prefixo e hífens, em qualquer caixa. Null quando não pode ser um ID.
export function normalizePrumoId(text: string): string | null {
  const compact = text.toUpperCase().replaceAll(/[^A-Z0-9]/gu, "");
  const body =
    compact.startsWith("PRM") && compact.length === BODY_LENGTH + 3 ? compact.slice(3) : compact;
  if (body.length !== BODY_LENGTH || Array.from(body).some((char) => !ALPHABET.includes(char))) {
    return null;
  }
  return `PRM-${body.slice(0, 4)}-${body.slice(4)}`;
}
