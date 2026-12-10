import { z } from "zod";

import type { Json } from "@/integrations/supabase/types";
import { daysBetween } from "@/lib/core/dates";

// Estado de um banco conectado, como cada tela mostra.
export type ItemHealth = "ok" | "syncing" | "waiting" | "reconnect" | "outdated" | "blocked";

export interface ItemState {
  readonly status: string;
  readonly identityMatch: string | null;
  readonly consentExpiresAt: string | null;
}

export function itemHealth(item: ItemState): ItemHealth {
  if (item.identityMatch === "mismatch") {
    return "blocked";
  }
  switch (item.status) {
    case "UPDATED":
      return "ok";
    case "UPDATING":
    case "CREATED":
      return "syncing";
    case "WAITING_USER_INPUT":
    case "WAITING_USER_ACTION":
      return "waiting";
    case "LOGIN_ERROR":
      return "reconnect";
    default:
      return "outdated";
  }
}

const CONSENT_WARNING_DAYS = 30;

// Dias até o consentimento vencer quando faltam 30 ou menos (negativo = vencido); null fora disso.
export function consentWarningDays(consentExpiresAt: string | null, today: string): number | null {
  if (consentExpiresAt === null) {
    return null;
  }
  const days = daysBetween(today, consentExpiresAt.slice(0, 10));
  return days <= CONSENT_WARNING_DAYS ? days : null;
}

export function countsInTotals(item: ItemState): boolean {
  return item.identityMatch !== "mismatch";
}

const SUBTYPES: ReadonlyMap<string, string> = new Map([
  ["CHECKING_ACCOUNT", "Conta corrente"],
  ["SAVINGS_ACCOUNT", "Poupança"],
  ["CREDIT_CARD", "Cartão de crédito"],
]);

export function accountKindName(subtype: string | null): string {
  return subtype === null ? "Conta" : (SUBTYPES.get(subtype) ?? "Conta");
}

// Linha de progresso da tela Sincronizando, lida do statusDetail da Pluggy.
export type ProductProgress = "fila" | "sincronizando" | "pronto" | "erro";

const productSchema = z
  .object({ isUpdated: z.boolean().nullish(), warnings: z.array(z.unknown()).nullish() })
  .nullish();
const detailSchema = z
  .object({
    accounts: productSchema,
    creditCards: productSchema,
    transactions: productSchema,
    investments: productSchema,
    identity: productSchema,
  })
  .nullish();

export type Product = "accounts" | "creditCards" | "transactions" | "investments" | "identity";

export function productProgress(
  detail: Json,
  product: Product,
  itemStatus: string,
): ProductProgress {
  if (itemStatus === "UPDATED") {
    return "pronto";
  }
  const parsed = detailSchema.safeParse(detail);
  const entry = parsed.success ? parsed.data?.[product] : null;
  if (entry === null || entry === undefined) {
    return itemStatus === "UPDATING" ? "sincronizando" : "fila";
  }
  if ((entry.warnings ?? []).length > 0) {
    return "erro";
  }
  return entry.isUpdated === true ? "pronto" : "sincronizando";
}
