// Troca a categoria de uma transação (e, se pedido, cria a regra para as próximas da mesma loja).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isCategoryId } from "@/lib/core/categories";

const schema = z.object({
  transactionId: z.string().min(1).max(80),
  categoryId: z.string().min(1).max(40),
  always: z.boolean(),
});

export const recategorize = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => schema.parse(data))
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    if (!isCategoryId(data.categoryId)) {
      return { ok: false };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: tx } = await supabaseAdmin
      .from("transactions")
      .select("id, local_date, merchant_cnpj, merchant_name, description")
      .eq("id", data.transactionId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (tx === null) {
      return { ok: false };
    }
    await supabaseAdmin
      .from("transactions")
      .update({ category_id: data.categoryId, user_category_override: true })
      .eq("id", tx.id);
    let from = tx.local_date;
    if (data.always) {
      const matchText = tx.merchant_cnpj === null ? (tx.merchant_name ?? tx.description) : null;
      await supabaseAdmin.from("category_rules").insert({
        user_id: context.userId,
        match_cnpj: tx.merchant_cnpj,
        match_text: matchText,
        category_id: data.categoryId,
      });
      // Aplica a regra às transações já existentes da mesma loja que não foram escolhidas à mão.
      let same = supabaseAdmin
        .from("transactions")
        .update({ category_id: data.categoryId })
        .eq("user_id", context.userId)
        .eq("user_category_override", false);
      same =
        tx.merchant_cnpj === null
          ? same.ilike("description", `%${(matchText ?? "").replaceAll("%", "")}%`)
          : same.eq("merchant_cnpj", tx.merchant_cnpj);
      await same;
      from = "2000-01-01";
    }
    await supabaseAdmin.rpc("refresh_spend_daily", {
      target_user: context.userId,
      from_date: from,
    });
    return { ok: true };
  });
