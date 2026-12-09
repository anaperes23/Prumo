import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createConnectToken, removeItem, syncItem } from "@/lib/pluggy.server";

const itemSchema = z.object({ itemId: z.uuid() });

export interface BankLinkStart {
  // The token that opens the connection window, or null when the connection cannot start now.
  readonly token: string | null;
}

// Opens a bank connection for the signed-in person. The token is made for their account only.
export const startBankLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<BankLinkStart> => {
    try {
      return { token: await createConnectToken(context.userId) };
    } catch {
      return { token: null };
    }
  });

export interface BankLinkResult {
  readonly connected: boolean;
  readonly accounts: number;
  readonly entries: number;
}

// After the person finished in the connection window: brings the accounts, cards and movements
// of that connection into their account. A connection made by someone else is refused.
export const finishBankLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => itemSchema.parse(data))
  .handler(async ({ data, context }): Promise<BankLinkResult> => {
    try {
      const result = await syncItem(data.itemId, context.userId);
      return {
        connected: result.status === "synced",
        accounts: result.accounts,
        entries: result.entries,
      };
    } catch {
      return { connected: false, accounts: 0, entries: 0 };
    }
  });

// Disconnects a bank of the signed-in person and removes what it brought.
export const removeBankLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => itemSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ removed: boolean }> => {
    try {
      return { removed: await removeItem(data.itemId, context.userId) };
    } catch {
      return { removed: false };
    }
  });
