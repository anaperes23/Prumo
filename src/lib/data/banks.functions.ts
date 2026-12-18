// Bancos conectados pela Pluggy: abrir o widget, registrar, atualizar e desconectar.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const itemSchema = z.object({ itemId: z.string().min(1).max(80) });
const tokenSchema = z.object({ itemId: z.string().min(1).max(80).optional() });

export interface ConnectToken {
  readonly token: string | null;
  readonly problem: string | null;
}

function webhookUrl(): string | null {
  const base = process.env["PRUMO_PUBLIC_URL"] ?? "";
  return base === "" ? null : `${base.replace(/\/$/u, "")}/api/public/pluggy/webhook`;
}

export const createConnectToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => tokenSchema.parse(data))
  .handler(async ({ data, context }): Promise<ConnectToken> => {
    const pluggy = await import("@/lib/server/pluggy.server");
    if (!pluggy.isPluggyReady()) {
      return { token: null, problem: "A conexão com bancos ainda não está configurada." };
    }
    if (data.itemId !== undefined) {
      const { data: own } = await context.supabase
        .from("pluggy_items")
        .select("id")
        .eq("id", data.itemId)
        .eq("user_id", context.userId)
        .maybeSingle();
      if (own === null) {
        return { token: null, problem: "Esse banco não é seu." };
      }
    }
    try {
      return {
        token: await pluggy.createConnectToken(context.userId, data.itemId ?? null, webhookUrl()),
        problem: null,
      };
    } catch {
      return { token: null, problem: "Não deu para abrir a conexão agora. Tente de novo." };
    }
  });

export interface Registered {
  readonly status: "synced" | "pending" | "removed" | "refused" | "error";
}

// Chamado quando o widget devolve o item. A Pluggy confirma o dono (clientUserId).
export const registerItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => itemSchema.parse(data))
  .handler(async ({ data, context }): Promise<Registered> => {
    const { syncItem } = await import("@/lib/server/sync.server");
    try {
      const result = await syncItem(data.itemId, "connect", context.userId);
      return { status: result.status };
    } catch {
      return { status: "error" };
    }
  });

export const refreshItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => itemSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    const { data: own } = await context.supabase
      .from("pluggy_items")
      .select("id")
      .eq("id", data.itemId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (own === null) {
      return { ok: false };
    }
    const pluggy = await import("@/lib/server/pluggy.server");
    try {
      await pluggy.requestItemUpdate(data.itemId);
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.from("pluggy_items").update({ status: "UPDATING" }).eq("id", data.itemId);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  });

// Ao abrir o app: pede à Pluggy dados novos de cada banco da pessoa (quando o banco deixa) e
// já grava o que a Pluggy tem de mais recente. Um banco com problema não atrapalha os outros.
// Com `compartilhadas`, atualiza também os bancos de quem compartilha os dados com a pessoa
// (só de quem tem um compartilhamento ativo com ela), para a visão Nós abrir com valores novos.
const syncSchema = z.object({ compartilhadas: z.boolean().optional() });

async function sharedOwners(readerId: string): Promise<ReadonlyArray<string>> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("share_grants")
    .select("owner_id")
    .eq("reader_id", readerId)
    .eq("status", "active");
  return (data ?? []).map((grant) => grant.owner_id);
}

export const syncMyBanks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => syncSchema.parse(data ?? {}))
  .handler(async ({ data, context }): Promise<{ readonly synced: number }> => {
    const owners = [
      context.userId,
      ...(data.compartilhadas === true ? await sharedOwners(context.userId) : []),
    ];
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: items } = await supabaseAdmin
      .from("pluggy_items")
      .select("id, user_id")
      .in("user_id", owners);
    const list = items ?? [];
    if (list.length === 0) {
      return { synced: 0 };
    }
    const pluggy = await import("@/lib/server/pluggy.server");
    const { syncItem } = await import("@/lib/server/sync.server");
    const results = await Promise.allSettled(
      list.map(async (item) => {
        // MeuPluggy e alguns bancos não aceitam atualização sob demanda: segue com o que houver.
        await pluggy.requestItemUpdate(item.id).catch(() => null);
        return syncItem(item.id, "manual", item.user_id);
      }),
    );
    return {
      synced: results.filter(
        (result) => result.status === "fulfilled" && result.value.status === "synced",
      ).length,
    };
  });

export const disconnectItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => itemSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    const { data: own } = await context.supabase
      .from("pluggy_items")
      .select("id")
      .eq("id", data.itemId)
      .eq("user_id", context.userId)
      .maybeSingle();
    if (own === null) {
      return { ok: false };
    }
    const pluggy = await import("@/lib/server/pluggy.server");
    const { dropItem } = await import("@/lib/server/sync.server");
    try {
      await pluggy.deleteItem(data.itemId);
      await dropItem(data.itemId);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  });
