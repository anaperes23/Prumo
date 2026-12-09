import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createConnectToken, removeItem, syncItem } from "@/lib/pluggy.server";

const itemSchema = z.object({ itemId: z.uuid() });

export interface BankLinkStart {
  readonly token: string | null;
}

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

export const finishBankLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => itemSchema.parse(data))
  .handler(async ({ data, context }): Promise<BankLinkResult> => {
    try {
      const result = await syncItem(data.itemId, context.userId);
      console.log("[pluggy] finish result", result);
      return {
        connected: result.status === "synced",
        accounts: result.accounts,
        entries: result.entries,
      };
    } catch (error) {
      console.log("[pluggy] finish error", error);
      return { connected: false, accounts: 0, entries: 0 };
    }
  });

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
