// Escopo de leitura: só eu, só a outra pessoa ou nós dois.
export type Scope =
  | { readonly kind: "me" }
  | { readonly kind: "user"; readonly userId: string }
  | { readonly kind: "together" };

export type Permission = "saldos" | "cartoes" | "gastos" | "investimentos";

export const PERMISSIONS: ReadonlyArray<{ readonly id: Permission; readonly name: string }> = [
  { id: "saldos", name: "Saldos" },
  { id: "cartoes", name: "Cartões e faturas" },
  { id: "gastos", name: "Gastos e transações" },
  { id: "investimentos", name: "Investimentos" },
];

export interface ReadGrant {
  readonly ownerId: string;
  readonly permissions: ReadonlyArray<string>;
}

export function parseScope(text: string | undefined): Scope {
  if (text === "together") {
    return { kind: "together" };
  }
  if (text !== undefined && text.startsWith("user:")) {
    return { kind: "user", userId: text.slice(5) };
  }
  return { kind: "me" };
}

export function scopeKey(scope: Scope): string {
  if (scope.kind === "user") {
    return `user:${scope.userId}`;
  }
  return scope.kind;
}

// Quem entra na consulta para uma permissão. A RLS do banco confere de novo.
export function ownersFor(
  scope: Scope,
  me: string,
  grants: ReadonlyArray<ReadGrant>,
  permission: Permission,
): ReadonlyArray<string> {
  const allowed = grants.flatMap((grant) =>
    grant.permissions.includes(permission) ? [grant.ownerId] : [],
  );
  if (scope.kind === "me") {
    return [me];
  }
  if (scope.kind === "user") {
    return allowed.includes(scope.userId) ? [scope.userId] : [];
  }
  return [me, ...allowed];
}
