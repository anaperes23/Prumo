// Conta compartilhada: pedir pelo ID Prumo, o dono aprova com permissões, revogar e bloquear.
// O acesso é de mão única: quem aprova mostra os próprios dados para quem pediu.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizePrumoId } from "@/lib/core/prumo-id";

const PERMISSION = z.enum(["saldos", "cartoes", "gastos", "investimentos"]);
const MAX_PENDING = 5;

export interface ShareAnswer {
  readonly ok: boolean;
  readonly problem: string | null;
}

const requestSchema = z.object({ prumoId: z.string().max(20), offerReciprocal: z.boolean() });

export const requestShare = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => requestSchema.parse(data))
  .handler(async ({ data, context }): Promise<ShareAnswer> => {
    const prumoId = normalizePrumoId(data.prumoId);
    if (prumoId === null) {
      return { ok: false, problem: "O ID Prumo tem o formato PRM-XXXX-XXXX." };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: owner } = await supabaseAdmin
      .from("profiles")
      .select("user_id")
      .eq("prumo_id", prumoId)
      .is("deleted_at", null)
      .maybeSingle();
    // A mesma resposta para ID inexistente e bloqueado: ninguém descobre quem bloqueou.
    const generic: ShareAnswer = { ok: true, problem: null };
    if (owner === null) {
      return { ok: false, problem: "Não encontramos esse ID Prumo." };
    }
    if (owner.user_id === context.userId) {
      return { ok: false, problem: "Esse é o seu próprio ID." };
    }
    const { data: block } = await supabaseAdmin
      .from("share_blocks")
      .select("owner_id")
      .eq("owner_id", owner.user_id)
      .eq("blocked_user_id", context.userId)
      .maybeSingle();
    if (block !== null) {
      return generic;
    }
    const { count } = await supabaseAdmin
      .from("share_requests")
      .select("id", { count: "exact", head: true })
      .eq("requester_id", context.userId)
      .eq("status", "pending");
    if ((count ?? 0) >= MAX_PENDING) {
      return { ok: false, problem: "Você tem pedidos demais esperando resposta." };
    }
    const { data: grant } = await supabaseAdmin
      .from("share_grants")
      .select("id")
      .eq("owner_id", owner.user_id)
      .eq("reader_id", context.userId)
      .eq("status", "active")
      .maybeSingle();
    if (grant !== null) {
      return { ok: false, problem: "Essa pessoa já compartilha com você." };
    }
    const { error } = await supabaseAdmin.from("share_requests").insert({
      requester_id: context.userId,
      owner_id: owner.user_id,
      offer_reciprocal: data.offerReciprocal,
    });
    if (error !== null) {
      return { ok: false, problem: "Já existe um pedido esperando essa pessoa." };
    }
    await supabaseAdmin
      .from("notifications")
      .insert({ user_id: owner.user_id, type: "compartilhamento", payload: { kind: "pedido" } });
    return generic;
  });

const decideSchema = z.object({
  requestId: z.uuid(),
  approve: z.boolean(),
  permissions: z.array(PERMISSION).max(4),
  excludedItemIds: z.array(z.string().max(80)).max(50),
  block: z.boolean(),
});

export const decideShare = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => decideSchema.parse(data))
  .handler(async ({ data, context }): Promise<ShareAnswer> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: request } = await supabaseAdmin
      .from("share_requests")
      .select("id, requester_id, owner_id, status, expires_at, offer_reciprocal")
      .eq("id", data.requestId)
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (request === null || request.status !== "pending") {
      return { ok: false, problem: "Esse pedido não está mais esperando." };
    }
    const now = new Date().toISOString();
    if (request.expires_at < now) {
      await supabaseAdmin.from("share_requests").update({ status: "expired" }).eq("id", request.id);
      return { ok: false, problem: "Esse pedido venceu." };
    }
    if (!data.approve || data.permissions.length === 0) {
      await supabaseAdmin
        .from("share_requests")
        .update({ status: "rejected", decided_at: now })
        .eq("id", request.id);
      if (data.block) {
        await supabaseAdmin
          .from("share_blocks")
          .upsert({ owner_id: context.userId, blocked_user_id: request.requester_id });
      }
      return { ok: true, problem: null };
    }
    await supabaseAdmin
      .from("share_requests")
      .update({ status: "approved", decided_at: now })
      .eq("id", request.id);
    const { error } = await supabaseAdmin.from("share_grants").insert({
      owner_id: context.userId,
      reader_id: request.requester_id,
      permissions: data.permissions,
      excluded_item_ids: data.excludedItemIds,
    });
    await supabaseAdmin.from("consents").insert({
      user_id: context.userId,
      type: "compartilhamento",
      version: "1",
      text_hash: "compartilhamento-v1",
      details: { reader: request.requester_id, permissions: data.permissions },
    });
    await supabaseAdmin
      .from("notifications")
      .insert({
        user_id: request.requester_id,
        type: "compartilhamento",
        payload: { kind: "aprovado" },
      });
    return error === null
      ? { ok: true, problem: null }
      : { ok: false, problem: "Não deu para aprovar agora." };
  });

const grantSchema = z.object({
  grantId: z.uuid(),
  permissions: z.array(PERMISSION).max(4),
  excludedItemIds: z.array(z.string().max(80)).max(50),
});

export const updateGrant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => grantSchema.parse(data))
  .handler(async ({ data, context }): Promise<ShareAnswer> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("share_grants")
      .update({ permissions: data.permissions, excluded_item_ids: data.excludedItemIds })
      .eq("id", data.grantId)
      .eq("owner_id", context.userId)
      .eq("status", "active");
    return error === null
      ? { ok: true, problem: null }
      : { ok: false, problem: "Não deu para salvar." };
  });

const revokeSchema = z.object({ grantId: z.uuid() });

// Qualquer um dos dois lados encerra o compartilhamento na hora.
export const revokeGrant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => revokeSchema.parse(data))
  .handler(async ({ data, context }): Promise<ShareAnswer> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("share_grants")
      .update({
        status: "revoked",
        revoked_at: new Date().toISOString(),
        revoked_by: context.userId,
      })
      .eq("id", data.grantId)
      .or(`owner_id.eq.${context.userId},reader_id.eq.${context.userId}`);
    return error === null
      ? { ok: true, problem: null }
      : { ok: false, problem: "Não deu para encerrar." };
  });

const cancelSchema = z.object({ requestId: z.uuid() });

export const cancelShareRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => cancelSchema.parse(data))
  .handler(async ({ data, context }): Promise<ShareAnswer> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("share_requests")
      .update({ status: "canceled" })
      .eq("id", data.requestId)
      .eq("requester_id", context.userId)
      .eq("status", "pending");
    return { ok: true, problem: null };
  });
