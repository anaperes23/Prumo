import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { findBank } from "@/lib/finance/banks";
import type { PanelEventRecord } from "@/lib/panel-events.server";
import { deletePanelEvents } from "@/lib/panel-events.server";
import type { ScreenUsage } from "@/lib/panel-rules";
import { isPanelAuthorized, rankScreens } from "@/lib/panel-rules";
import { closeUserItems } from "@/lib/pluggy.server";
import type { FeatureCode } from "@/lib/shortcuts";
import { FEATURES } from "@/lib/shortcuts";
import { STATEMENT_BUCKET } from "@/lib/statement-file-policy";

const TOKEN_NAME = "PRUMO_PANEL_TOKEN";
// Supabase Auth has no "forever": 100 years stands for "until re-enabled".
const DISABLED_FOR = "876000h";

const overviewSchema = z.object({
  total_users: z.number(),
  disabled_users: z.number(),
  new_users: z.number(),
  active_users: z.number(),
  visits: z.number(),
  anonymous_visits: z.number(),
  anonymous_visitors: z.number(),
  paths: z.array(
    z.object({
      path: z.string(),
      visits: z.number(),
      people: z.number(),
      anonymous_visits: z.number(),
    }),
  ),
  daily: z.array(
    z.object({
      day: z.string(),
      visits: z.number(),
      visitors: z.number(),
      anonymous_visits: z.number(),
    }),
  ),
});

const usersSchema = z.array(
  z.object({
    id: z.string(),
    email: z.string().nullable(),
    display_name: z.string().nullable(),
    created_at: z.string(),
    last_sign_in_at: z.string().nullable(),
    email_confirmed: z.boolean(),
    disabled: z.boolean(),
    onboarding_done: z.boolean(),
    bank_codes: z.array(z.string()),
    visits: z.number(),
    last_visit_at: z.string().nullable(),
  }),
);

export interface PanelUser {
  readonly id: string;
  readonly email: string | null;
  readonly name: string | null;
  readonly createdAt: string;
  readonly lastSignInAt: string | null;
  readonly lastVisitAt: string | null;
  readonly visits: number;
  readonly emailConfirmed: boolean;
  readonly disabled: boolean;
  readonly onboardingDone: boolean;
  readonly bankCount: number;
  readonly banks: ReadonlyArray<string>;
}

export interface PanelOverview {
  readonly periodDays: number;
  readonly users: {
    readonly total: number;
    readonly new: number;
    readonly active: number;
    readonly disabled: number;
  };
  readonly visits: {
    readonly total: number;
    readonly anonymous: number;
    readonly anonymousVisitors: number;
  };
  readonly banks: {
    readonly averagePerUser: number;
    readonly byBank: ReadonlyArray<{ readonly name: string; readonly users: number }>;
  };
  readonly screens: ReadonlyArray<ScreenUsage>;
  readonly daily: ReadonlyArray<{
    readonly day: string;
    readonly visits: number;
    readonly visitors: number;
    readonly anonymousVisits: number;
  }>;
}

export interface PanelFeature {
  readonly code: FeatureCode;
  readonly name: string;
  readonly description: string;
  readonly enabled: boolean;
  readonly enabledByDefault: boolean;
  // Null while nobody changed the value set in code.
  readonly changedAt: string | null;
}

export type PanelBody =
  | PanelOverview
  | { readonly users: ReadonlyArray<PanelUser> }
  | { readonly id: string; readonly disabled: boolean }
  | { readonly id: string; readonly deleted: true }
  | { readonly features: ReadonlyArray<PanelFeature> }
  | PanelFeature
  | { readonly events: ReadonlyArray<PanelEventRecord> }
  | { readonly sent: boolean }
  | { readonly error: string; readonly detail?: string };

function json(status: number, body: PanelBody): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

// Returns the refusal to send back, or null when the caller holds the panel key.
export function refusal(request: Request): Response | null {
  const token = process.env[TOKEN_NAME];
  if (token === undefined || token === "") {
    return json(503, { error: "A chave do painel ainda não foi configurada no Prumo." });
  }
  if (!isPanelAuthorized(request.headers.get("authorization"), token)) {
    return json(401, { error: "Chave do painel ausente ou incorreta." });
  }
  return null;
}

export function failure(detail: string): Response {
  return json(500, { error: "Não foi possível concluir o pedido.", detail });
}

export function success(body: PanelBody): Response {
  return json(200, body);
}

export function invalid(message: string): Response {
  return json(400, { error: message });
}

function bankName(code: string): string {
  return findBank(code)?.name ?? code;
}

export async function readUsers(): Promise<Array<PanelUser>> {
  const { data, error } = await supabaseAdmin.rpc("admin_users");
  if (error !== null) {
    throw new Error(error.message);
  }
  return usersSchema.parse(data).map((row) => {
    // The banks of the statements and invoices the person sent.
    const banks = row.bank_codes.map((code) => bankName(code));
    return {
      id: row.id,
      email: row.email,
      name: row.display_name,
      createdAt: row.created_at,
      lastSignInAt: row.last_sign_in_at,
      lastVisitAt: row.last_visit_at,
      visits: row.visits,
      emailConfirmed: row.email_confirmed,
      disabled: row.disabled,
      onboardingDone: row.onboarding_done,
      bankCount: banks.length,
      banks,
    };
  });
}

export async function readOverview(days: number): Promise<PanelOverview> {
  const [{ data, error }, users] = await Promise.all([
    supabaseAdmin.rpc("admin_overview", { _days: days }),
    readUsers(),
  ]);
  if (error !== null) {
    throw new Error(error.message);
  }
  const row = overviewSchema.parse(data);
  const perBank = new Map<string, number>();
  let connections = 0;
  for (const user of users) {
    connections += user.bankCount;
    for (const bank of user.banks) {
      perBank.set(bank, (perBank.get(bank) ?? 0) + 1);
    }
  }
  return {
    periodDays: days,
    users: {
      total: row.total_users,
      new: row.new_users,
      active: row.active_users,
      disabled: row.disabled_users,
    },
    visits: {
      total: row.visits,
      anonymous: row.anonymous_visits,
      anonymousVisitors: row.anonymous_visitors,
    },
    banks: {
      averagePerUser: users.length === 0 ? 0 : Math.round((connections / users.length) * 10) / 10,
      byBank: [...perBank.entries()]
        .map(([name, count]) => ({ name, users: count }))
        .toSorted((a, b) => b.users - a.users || a.name.localeCompare(b.name, "pt-BR")),
    },
    screens: rankScreens(
      row.paths.map((entry) => ({
        path: entry.path,
        visits: entry.visits,
        people: entry.people,
        anonymousVisits: entry.anonymous_visits,
      })),
    ),
    daily: row.daily.map((entry) => ({
      day: entry.day,
      visits: entry.visits,
      visitors: entry.visitors,
      anonymousVisits: entry.anonymous_visits,
    })),
  };
}

// A disabled account keeps its data but can no longer sign in.
export async function setUserDisabled(userId: string, disabled: boolean): Promise<void> {
  const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, {
    ban_duration: disabled ? DISABLED_FOR : "none",
  });
  if (error !== null) {
    throw new Error(error.message);
  }
}

async function deleteStatementFiles(userId: string): Promise<void> {
  const storage = supabaseAdmin.storage.from(STATEMENT_BUCKET);
  const { data, error } = await storage.list(userId, { limit: 1000 });
  if (error !== null) {
    throw new Error(error.message);
  }
  if (data.length === 0) {
    return;
  }
  const removed = await storage.remove(data.map((file) => `${userId}/${file.name}`));
  if (removed.error !== null) {
    throw new Error(removed.error.message);
  }
  if (data.length === 1000) {
    await deleteStatementFiles(userId);
  }
}

// Removes the account and everything stored for it. This cannot be undone.
export async function deleteUser(userId: string): Promise<void> {
  const profile = await supabaseAdmin
    .from("profiles")
    .select("avatar_path")
    .eq("id", userId)
    .maybeSingle();
  if (profile.error !== null) {
    throw new Error(profile.error.message);
  }
  await closeUserItems(userId);
  await deleteStatementFiles(userId);
  await deletePanelEvents(userId);
  const cleared = await supabaseAdmin.rpc("admin_delete_user_data", { _user_id: userId });
  if (cleared.error !== null) {
    throw new Error(cleared.error.message);
  }
  const avatarPath = profile.data?.avatar_path ?? null;
  if (avatarPath !== null) {
    await supabaseAdmin.storage.from("avatars").remove([avatarPath]);
  }
  const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
  if (error !== null) {
    throw new Error(error.message);
  }
}

// Every feature switch: the value set in code, unless the panel saved another one.
export async function readFeatures(): Promise<Array<PanelFeature>> {
  const { data, error } = await supabaseAdmin
    .from("feature_settings")
    .select("code, enabled, updated_at");
  if (error !== null) {
    throw new Error(error.message);
  }
  const saved = new Map(data.map((row) => [row.code, row]));
  return FEATURES.map((feature) => {
    const row = saved.get(feature.code);
    return {
      code: feature.code,
      name: feature.name,
      description: feature.description,
      enabled: row?.enabled ?? feature.enabledByDefault,
      enabledByDefault: feature.enabledByDefault,
      changedAt: row?.updated_at ?? null,
    };
  });
}

// Shows or hides one feature for everyone using the app.
export async function setFeature(code: FeatureCode, enabled: boolean): Promise<PanelFeature> {
  const { error } = await supabaseAdmin
    .from("feature_settings")
    .upsert({ code, enabled, updated_at: new Date().toISOString() });
  if (error !== null) {
    throw new Error(error.message);
  }
  const found = (await readFeatures()).find((feature) => feature.code === code);
  if (found === undefined) {
    throw new Error("Funcionalidade não encontrada.");
  }
  return found;
}
