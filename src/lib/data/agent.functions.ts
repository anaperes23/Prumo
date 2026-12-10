// Chat do app com o agente: grava a mensagem, executa o pedido (anotar, categorizar, lembrete, dúvida) e responde.
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database, Json } from "@/integrations/supabase/types";
import type { Intent, Numbers } from "@/lib/core/agent";
import { answerDoubt, isAgentMode, readIntent } from "@/lib/core/agent";
import { categoryName } from "@/lib/core/categories";
import { addDays, addMonths, daysBetween, monthOf, todayInSaoPaulo } from "@/lib/core/dates";
import { formatCents } from "@/lib/core/money";

const schema = z.object({
  text: z.string().trim().min(1).max(500),
  mode: z.string().max(20).nullable(),
});

export interface AgentReply {
  readonly ok: boolean;
}

type Admin = SupabaseClient<Database>;

function shortDay(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

async function numbersFor(admin: Admin, userId: string, today: string): Promise<Numbers> {
  const month = monthOf(today);
  const [spend, items, accounts, investments] = await Promise.all([
    admin
      .from("spend_daily")
      .select("category_id, amount_cents")
      .eq("user_id", userId)
      .gte("date", `${month}-01`),
    admin.from("pluggy_items").select("id, identity_match").eq("user_id", userId),
    admin.from("accounts").select("item_id, type, balance_cents, due_date").eq("user_id", userId),
    admin
      .from("investments")
      .select("item_id, gross_cents")
      .eq("user_id", userId)
      .eq("status", "ACTIVE"),
  ]);
  const blocked = new Set(
    (items.data ?? []).filter((item) => item.identity_match === "mismatch").map((item) => item.id),
  );
  const byCategory = new Map<string, number>();
  for (const row of spend.data ?? []) {
    byCategory.set(row.category_id, (byCategory.get(row.category_id) ?? 0) + row.amount_cents);
  }
  const top = Array.from(byCategory.entries()).toSorted((a, b) => b[1] - a[1])[0];
  const counted = (accounts.data ?? []).filter((account) => !blocked.has(account.item_id));
  const dues = counted
    .filter(
      (account) =>
        account.type === "CREDIT" && account.due_date !== null && account.due_date >= today,
    )
    .flatMap((account) => (account.due_date === null ? [] : [account.due_date]))
    .toSorted();
  const lastDay = addDays(`${addMonths(month, 1)}-01`, -1);
  return {
    monthSpentCents: Array.from(byCategory.values()).reduce((sum, cents) => sum + cents, 0),
    topCategory: top === undefined ? null : categoryName(top[0]),
    balanceCents: counted
      .filter((account) => account.type === "BANK")
      .reduce((sum, account) => sum + (account.balance_cents ?? 0), 0),
    openBillsCents: counted
      .filter((account) => account.type === "CREDIT")
      .reduce((sum, account) => sum + Math.max(0, account.balance_cents ?? 0), 0),
    nextDue: dues[0] === undefined ? null : shortDay(dues[0]),
    investedCents: (investments.data ?? [])
      .filter((inv) => !blocked.has(inv.item_id))
      .reduce((sum, inv) => sum + inv.gross_cents, 0),
    daysLeftInMonth: daysBetween(today, lastDay) + 1,
  };
}

interface Outcome {
  readonly text: string;
  readonly action: Json;
}

async function carryOut(
  admin: Admin,
  userId: string,
  intent: Intent,
  today: string,
): Promise<Outcome> {
  if (intent.kind === "anotar") {
    if (intent.cents === null || intent.cents <= 0) {
      return {
        text: "Quanto foi? Me diga o valor, por exemplo: gastei 45 no mercado.",
        action: { action: "anotar", ok: false },
      };
    }
    const id = crypto.randomUUID();
    const { error } = await admin.from("transactions").insert({
      id,
      user_id: userId,
      occurred_at: new Date().toISOString(),
      local_date: today,
      description: intent.description,
      amount_cents: -intent.cents,
      type: "DEBIT",
      category_id: intent.categoryId,
      user_category_override: true,
      is_manual: true,
    });
    if (error !== null) {
      return {
        text: "Não consegui anotar agora. Tente de novo em instantes.",
        action: { action: "anotar", ok: false },
      };
    }
    await admin.rpc("refresh_spend_daily", { target_user: userId, from_date: today });
    return {
      text: `Anotei ${formatCents(intent.cents)} em ${categoryName(intent.categoryId)}: "${intent.description}". Se a categoria não for essa, é só pedir para mudar.`,
      action: { action: "anotar", ok: true, transactionId: id },
    };
  }
  if (intent.kind === "lembrete") {
    await admin.from("notifications").insert({
      user_id: userId,
      type: "lembrete",
      payload: { text: intent.text, day: intent.day },
    });
    const when = intent.day === null ? "" : ` para ${shortDay(intent.day)}`;
    return {
      text: `Combinado, lembrete criado${when}: "${intent.text}".`,
      action: { action: "lembrete", ok: true, text: intent.text, day: intent.day },
    };
  }
  if (intent.kind === "categorizar") {
    if (intent.categoryId === null) {
      return {
        text: "Para qual categoria? Por exemplo: muda a compra da Amazon para Compras.",
        action: { action: "categorizar", ok: false },
      };
    }
    if (intent.query === null) {
      return {
        text: `Qual compra vai para ${categoryName(intent.categoryId)}? Me diga o nome da loja.`,
        action: { action: "categorizar", ok: false },
      };
    }
    const pattern = `%${intent.query.replaceAll("%", "")}%`;
    const { data: found } = await admin
      .from("transactions")
      .select("id, description, merchant_name, local_date, amount_cents")
      .eq("user_id", userId)
      .or(`description.ilike.${pattern},merchant_name.ilike.${pattern}`)
      .order("occurred_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (found === null) {
      return {
        text: `Não achei nenhuma compra com "${intent.query}". Confira o nome como aparece na fatura ou no extrato.`,
        action: { action: "categorizar", ok: false },
      };
    }
    await admin
      .from("transactions")
      .update({ category_id: intent.categoryId, user_category_override: true })
      .eq("id", found.id);
    await admin.rpc("refresh_spend_daily", { target_user: userId, from_date: found.local_date });
    return {
      text: `Pronto: "${found.merchant_name ?? found.description}" de ${shortDay(found.local_date)} (${formatCents(Math.abs(found.amount_cents))}) agora está em ${categoryName(intent.categoryId)}.`,
      action: { action: "categorizar", ok: true, transactionId: found.id },
    };
  }
  const numbers = await numbersFor(admin, userId, today);
  return {
    text: answerDoubt(intent.topic, intent.cents, numbers),
    action: { action: "duvida", topic: intent.topic },
  };
}

export const sendToAgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => schema.parse(data))
  .handler(async ({ data, context }): Promise<AgentReply> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("agent")
      .eq("user_id", context.userId)
      .maybeSingle();
    const agent = profile?.agent === "nick" ? "nick" : "julia";
    const mode = data.mode !== null && isAgentMode(data.mode) ? data.mode : null;
    const today = todayInSaoPaulo();
    const { error } = await supabaseAdmin.from("agent_messages").insert({
      user_id: context.userId,
      agent,
      channel: "app",
      role: "user",
      content: data.text,
      tool_calls: { mode },
    });
    if (error !== null) {
      return { ok: false };
    }
    const outcome = await carryOut(
      supabaseAdmin,
      context.userId,
      readIntent(data.text, mode, today),
      today,
    );
    await supabaseAdmin.from("agent_messages").insert({
      user_id: context.userId,
      agent,
      channel: "app",
      role: "assistant",
      content: outcome.text,
      tool_calls: outcome.action,
    });
    return { ok: true };
  });
