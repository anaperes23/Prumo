// Rules shared by visit recording and the management panel connection. No React, no database.

const MIN_TOKEN_LENGTH = 32;
const MAX_PATH_LENGTH = 120;
const UNTRACKED_PREFIXES: ReadonlyArray<string> = ["/confirmar-email", "/api", "/lovable"];

const SCREEN_NAMES = new Map<string, string>([
  ["/", "Tela de abertura"],
  ["/auth", "Entrar ou criar conta"],
  ["/reset-password", "Nova senha"],
  ["/privacidade", "Política de privacidade"],
  ["/termos", "Termos de uso"],
  ["/boas-vindas", "Chegada ao aplicativo"],
  ["/inicio", "Início"],
  ["/dias", "Seus dias"],
  ["/poupar", "Poupar"],
  ["/assinaturas", "Assinaturas"],
  ["/troca", "Trocar empréstimo"],
  ["/raio-x", "Raio-X"],
  ["/gastos", "Extrato completo"],
  ["/cartoes", "Cartões e contas"],
  ["/futuro", "Futuro"],
  ["/assistente", "Peça ao assistente"],
  ["/whatsapp", "Prévia do WhatsApp"],
  ["/perfil", "Perfil e privacidade"],
]);

// Screens opened for one item share a name, whatever the item.
const SCREEN_GROUPS: ReadonlyArray<readonly [string, string]> = [
  ["/corte/", "Detalhe de um corte"],
  ["/categoria/", "Categoria do Raio-X"],
];

// The panel connection only opens with the exact shared key, sent as "Bearer <key>".
export function isPanelAuthorized(header: string | null, token: string): boolean {
  if (header === null || token.length < MIN_TOKEN_LENGTH) {
    return false;
  }
  if (!header.startsWith("Bearer ")) {
    return false;
  }
  const sent = header.slice("Bearer ".length);
  // Compares every character so the time spent does not reveal how much of the key matched.
  let difference = sent.length ^ token.length;
  for (let index = 0; index < token.length; index += 1) {
    difference |= (sent.codePointAt(index) ?? 0) ^ (token.codePointAt(index) ?? 0);
  }
  return difference === 0;
}

// Which screen openings are recorded, and under which path. Null means "do not record".
export function trackedPath(path: string): string | null {
  const clean = path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
  if (!clean.startsWith("/") || clean.length > MAX_PATH_LENGTH) {
    return null;
  }
  const skipped = UNTRACKED_PREFIXES.some(
    (prefix) => clean === prefix || clean.startsWith(`${prefix}/`),
  );
  return skipped ? null : clean;
}

export function screenName(path: string): string {
  const group = SCREEN_GROUPS.find(([prefix]) => path.startsWith(prefix))?.[1];
  return SCREEN_NAMES.get(path) ?? group ?? path;
}

export interface PathVisits {
  readonly path: string;
  readonly visits: number;
  readonly people: number;
  readonly anonymousVisits: number;
}

export interface ScreenUsage extends PathVisits {
  readonly name: string;
}

// Most opened screens first; ties keep alphabetical order so the ranking is stable.
export function rankScreens(paths: ReadonlyArray<PathVisits>): Array<ScreenUsage> {
  return paths
    .map((entry) => ({ ...entry, name: screenName(entry.path) }))
    .toSorted((a, b) => b.visits - a.visits || a.name.localeCompare(b.name, "pt-BR"));
}
