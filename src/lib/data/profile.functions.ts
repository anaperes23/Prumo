// Cadastro e perfil: o que precisa do servidor (CPF cifrado, celular, aceite, conclusão, exclusão).
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isValidCpf } from "@/lib/core/cpf";
import { isValidEmail, TERMS_VERSION } from "@/lib/core/onboarding";
import { toE164 } from "@/lib/core/phone-mask";

export interface Saved {
  readonly ok: boolean;
  readonly problem: string | null;
}

const cpfSchema = z.object({ cpf: z.string().max(20) });

export const saveCpf = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => cpfSchema.parse(data))
  .handler(async ({ data, context }): Promise<Saved> => {
    if (!isValidCpf(data.cpf)) {
      return { ok: false, problem: "Esse CPF não é válido. Confira os números." };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { encryptDocument, hashDocument } = await import("@/lib/server/secrets.server");
    const hash = hashDocument(data.cpf);
    const { data: other } = await supabaseAdmin
      .from("profiles")
      .select("user_id")
      .eq("cpf_hash", hash)
      .maybeSingle();
    if (other !== null && other.user_id !== context.userId) {
      return { ok: false, problem: "Esse CPF já tem uma conta no Prumo. Entre com ela." };
    }
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ cpf_hash: hash, cpf_encrypted: encryptDocument(data.cpf) })
      .eq("user_id", context.userId);
    return error === null
      ? { ok: true, problem: null }
      : { ok: false, problem: "Não deu para salvar agora. Tente de novo." };
  });

const fieldSchema = z.object({
  field: z.enum(["cpf", "email", "celular"]),
  value: z.string().max(200),
});

// Confere um campo do cadastro na própria tela (formato e se já tem conta), antes de seguir.
// Usado antes de a conta existir; depois do login, saveCpf e saveContact fazem a mesma conferência.
export const checkSignupField = createServerFn({ method: "POST" })
  .validator((data) => fieldSchema.parse(data))
  .handler(async ({ data }): Promise<Saved> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.field === "cpf") {
      if (!isValidCpf(data.value)) {
        return { ok: false, problem: "Esse CPF não é válido. Confira os números." };
      }
      const { hashDocument } = await import("@/lib/server/secrets.server");
      const { data: other } = await supabaseAdmin
        .from("profiles")
        .select("user_id")
        .eq("cpf_hash", hashDocument(data.value))
        .maybeSingle();
      return other === null
        ? { ok: true, problem: null }
        : { ok: false, problem: "Esse CPF já tem uma conta no Prumo. Entre com ela." };
    }
    if (data.field === "email") {
      if (!isValidEmail(data.value)) {
        return { ok: false, problem: "Esse e-mail não parece certo." };
      }
      const { data: other } = await supabaseAdmin
        .from("profiles")
        .select("user_id")
        .eq("email", data.value.trim().toLowerCase())
        .maybeSingle();
      return other === null
        ? { ok: true, problem: null }
        : { ok: false, problem: "Já existe uma conta com esse e-mail. Entre com ela." };
    }
    const phone = toE164(data.value);
    if (phone === null) {
      return { ok: false, problem: "Use um celular com DDD, como (11) 98765-4321." };
    }
    const { data: other } = await supabaseAdmin
      .from("profiles")
      .select("user_id")
      .eq("phone_e164", phone)
      .maybeSingle();
    return other === null
      ? { ok: true, problem: null }
      : { ok: false, problem: "Esse celular já está em outra conta do Prumo." };
  });

interface ContactUpdate {
  email?: string;
  phone_e164?: string;
}

const contactSchema = z.object({
  email: z.string().max(200).optional(),
  phone: z.string().max(30).optional(),
});

// Sem envio de código por enquanto: e-mail e celular só são validados no formato.
export const saveContact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => contactSchema.parse(data))
  .handler(async ({ data, context }): Promise<Saved> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const update: ContactUpdate = {};
    if (data.email !== undefined) {
      if (!isValidEmail(data.email)) {
        return { ok: false, problem: "Esse e-mail não parece certo." };
      }
      update.email = data.email.trim().toLowerCase();
    }
    if (data.phone !== undefined) {
      const phone = toE164(data.phone);
      if (phone === null) {
        return { ok: false, problem: "Use um celular com DDD, como (11) 98765-4321." };
      }
      const { data: other } = await supabaseAdmin
        .from("profiles")
        .select("user_id")
        .eq("phone_e164", phone)
        .maybeSingle();
      if (other !== null && other.user_id !== context.userId) {
        return { ok: false, problem: "Esse celular já está em outra conta do Prumo." };
      }
      update.phone_e164 = phone;
    }
    const { error } = await supabaseAdmin
      .from("profiles")
      .update(update)
      .eq("user_id", context.userId);
    return error === null
      ? { ok: true, problem: null }
      : { ok: false, problem: "Não deu para salvar agora. Tente de novo." };
  });

const termsSchema = z.object({ whatsapp: z.boolean() });

export const acceptTerms = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => termsSchema.parse(data))
  .handler(async ({ data, context }): Promise<Saved> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { createHash } = await import("node:crypto");
    const hash = createHash("sha256").update(`prumo-termos-${TERMS_VERSION}`).digest("hex");
    const rows = [
      { user_id: context.userId, type: "termos", version: TERMS_VERSION, text_hash: hash },
      { user_id: context.userId, type: "privacidade", version: TERMS_VERSION, text_hash: hash },
    ];
    if (data.whatsapp) {
      rows.push({
        user_id: context.userId,
        type: "whatsapp",
        version: TERMS_VERSION,
        text_hash: hash,
      });
    }
    const { error } = await supabaseAdmin.from("consents").insert(rows);
    if (data.whatsapp) {
      const { data: profile } = await supabaseAdmin
        .from("profiles")
        .select("phone_e164")
        .eq("user_id", context.userId)
        .maybeSingle();
      if (profile !== null && profile.phone_e164 !== null) {
        await supabaseAdmin.from("whatsapp_links").upsert(
          {
            phone_e164: profile.phone_e164,
            user_id: context.userId,
            opt_in_at: new Date().toISOString(),
          },
          { onConflict: "user_id" },
        );
      }
    }
    return error === null
      ? { ok: true, problem: null }
      : { ok: false, problem: "Não deu para registrar o aceite." };
  });

export const finishOnboarding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Saved> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({ onboarding_completed_at: new Date().toISOString() })
      .eq("user_id", context.userId)
      .is("onboarding_completed_at", null);
    return error === null
      ? { ok: true, problem: null }
      : { ok: false, problem: "Não deu para concluir agora." };
  });

// Exclui a conta: desconecta os bancos na Pluggy e apaga o login (o resto cai em cascata).
export const deleteAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Saved> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const pluggy = await import("@/lib/server/pluggy.server");
    const { data: items } = await supabaseAdmin
      .from("pluggy_items")
      .select("id")
      .eq("user_id", context.userId);
    // A exclusão segue mesmo se a Pluggy falhar: o item órfão não tem mais dono no Prumo.
    await Promise.allSettled((items ?? []).map((item) => pluggy.deleteItem(item.id)));
    const { data: files } = await supabaseAdmin.storage.from("avatars").list(context.userId);
    if (files !== null && files.length > 0) {
      await supabaseAdmin.storage
        .from("avatars")
        .remove(files.map((file) => `${context.userId}/${file.name}`));
    }
    const { error } = await supabaseAdmin.auth.admin.deleteUser(context.userId);
    return error === null
      ? { ok: true, problem: null }
      : { ok: false, problem: "Não deu para excluir agora." };
  });

const visitSchema = z.object({ screen: z.string().min(1).max(40), scope: z.string().max(60) });

// Visita de uma tela; na de investimentos guarda o valor da carteira para "desde a última visita".
export const recordVisit = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => visitSchema.parse(data))
  .handler(
    async ({
      data,
      context,
    }): Promise<{ previousGrossCents: number | null; previousAt: string | null }> => {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: last } = await supabaseAdmin
        .from("user_visits")
        .select("seen_at, portfolio_gross_cents")
        .eq("user_id", context.userId)
        .eq("screen", data.screen)
        .eq("scope", data.scope)
        .order("seen_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      let gross: number | null = null;
      if (data.screen === "investimentos") {
        const { data: invs } = await supabaseAdmin
          .from("investments")
          .select("gross_cents")
          .eq("user_id", context.userId)
          .eq("status", "ACTIVE");
        gross = (invs ?? []).reduce((sum, inv) => sum + inv.gross_cents, 0);
      }
      await supabaseAdmin.from("user_visits").insert({
        user_id: context.userId,
        screen: data.screen,
        scope: data.scope,
        portfolio_gross_cents: gross,
      });
      return {
        previousGrossCents: last?.portfolio_gross_cents ?? null,
        previousAt: last?.seen_at ?? null,
      };
    },
  );
