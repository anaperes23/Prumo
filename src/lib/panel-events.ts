// Rules for the notices Prumo sends to the management panel. No React, no database.
import { createHmac } from "node:crypto";

import type { StatementKind } from "@/lib/finance/statements";

export type PanelEventType = "statement.added" | "statement.removed" | "panel.test";

export const SIGNATURE_HEADER = "x-prumo-signature";
export const TIMESTAMP_HEADER = "x-prumo-timestamp";

const FIRST_SUCCESS = 200;
const FIRST_NON_SUCCESS = 300;

// What travels to the panel: who and which bank, never balances or entries.
export interface PanelEvent {
  readonly id: string;
  readonly type: PanelEventType;
  readonly occurredAt: string;
  readonly userId: string | null;
  readonly bank: { readonly code: string; readonly name: string } | null;
  readonly fileKind: StatementKind | null;
}

// The panel recomputes this with the shared key, so a notice from anyone else is refused.
export function signPanelEvent(body: string, timestamp: string, token: string): string {
  return createHmac("sha256", token).update(`${timestamp}.${body}`).digest("hex");
}

// A notice only counts as arrived when the panel answered that it accepted it.
export function isDelivered(status: number | null): boolean {
  return status !== null && status >= FIRST_SUCCESS && status < FIRST_NON_SUCCESS;
}
