import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { findBank } from "@/lib/finance/banks";
import { sendPanelEvent } from "@/lib/panel-events.server";

const BANK_CODE_LENGTH = 40;
const kindSchema = z.enum(["conta", "fatura"]);

const changeSchema = z.object({
  change: z.enum(["added", "removed"]),
  uploadId: z.uuid(),
  bankCode: z.string().max(BANK_CODE_LENGTH),
  kind: kindSchema,
});

// Tells the management panel that a bank file entered or left the signed-in account.
// The saved file decides what is sent: a notice about a file that is not there is dropped.
export const reportStatementChange = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => changeSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ sent: boolean }> => {
    const found = await context.supabase
      .from("statement_uploads")
      .select("bank_code, kind")
      .eq("id", data.uploadId)
      .maybeSingle();
    if (found.error !== null) {
      return { sent: false };
    }
    if (data.change === "added") {
      const kind = kindSchema.safeParse(found.data?.kind);
      if (found.data === null || !kind.success) {
        return { sent: false };
      }
      const sent = await sendPanelEvent({
        type: "statement.added",
        userId: context.userId,
        bankCode: found.data.bank_code,
        fileKind: kind.data,
      });
      return { sent };
    }
    if (found.data !== null || findBank(data.bankCode) === undefined) {
      return { sent: false };
    }
    const sent = await sendPanelEvent({
      type: "statement.removed",
      userId: context.userId,
      bankCode: data.bankCode,
      fileKind: data.kind,
    });
    return { sent };
  });
