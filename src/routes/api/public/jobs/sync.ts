import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

// Tarefas agendadas (cron com segredo):
// - "investimentos": pede atualização dos bancos com investimentos, até 3 vezes por dia (a cada 8 horas).
// - "diario": fotografia diária dos investimentos e da carteira, e CDI do Banco Central.
const EIGHT_HOURS_MS = 8 * 60 * 60 * 1000;
const BATCH = 50;

async function askUpdate(itemId: string): Promise<boolean> {
  const pluggy = await import("@/lib/server/pluggy.server");
  try {
    await pluggy.requestItemUpdate(itemId);
    return true;
  } catch {
    // O próximo ciclo tenta de novo.
    return false;
  }
}

async function refreshInvestments(): Promise<number> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const limit = new Date(Date.now() - EIGHT_HOURS_MS).toISOString();
  const { data: withInvestments } = await supabaseAdmin
    .from("investments")
    .select("item_id")
    .eq("status", "ACTIVE");
  const ids = Array.from(new Set((withInvestments ?? []).map((row) => row.item_id)));
  if (ids.length === 0) {
    return 0;
  }
  const { data: items } = await supabaseAdmin
    .from("pluggy_items")
    .select("id")
    .in("id", ids)
    .eq("status", "UPDATED")
    .lt("last_updated_at", limit)
    .limit(BATCH);
  const asked = await Promise.all((items ?? []).map((item) => askUpdate(item.id)));
  return asked.filter(Boolean).length;
}

// Série 12 do SGS (CDI diário): {"data":"09/12/2026","valor":"0.055131"}.
const cdiSchema = z.array(
  z.object({ data: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/u), valor: z.string() }),
);

async function saveCdi(): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const response = await fetch(
    "https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados/ultimos/10?formato=json",
    {
      signal: AbortSignal.timeout(10_000),
    },
  );
  const parsed = cdiSchema.safeParse(await response.json());
  if (!parsed.success) {
    return;
  }
  const rows = parsed.data.flatMap((row) => {
    const [day, month, year] = row.data.split("/");
    const rate = Number(row.valor);
    return day === undefined || month === undefined || year === undefined || !Number.isFinite(rate)
      ? []
      : [{ date: `${year}-${month}-${day}`, rate_percent: rate }];
  });
  if (rows.length > 0) {
    await supabaseAdmin.from("cdi_daily").upsert(rows);
  }
}

async function daily(): Promise<number> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { savePortfolioSnapshot } = await import("@/lib/server/sync.server");
  const now = new Date().toISOString();
  const { data: investments } = await supabaseAdmin
    .from("investments")
    .select("id, user_id, gross_cents, net_cents")
    .eq("status", "ACTIVE");
  const rows = (investments ?? []).map((inv) => ({
    investment_id: inv.id,
    taken_at: now,
    user_id: inv.user_id,
    gross_cents: inv.gross_cents,
    net_cents: inv.net_cents,
    source: "diario",
  }));
  if (rows.length > 0) {
    await supabaseAdmin.from("investment_snapshots").upsert(rows);
  }
  const users = Array.from(new Set(rows.map((row) => row.user_id)));
  await Promise.all(users.map((user) => savePortfolioSnapshot(user)));
  try {
    await saveCdi();
  } catch {
    // Sem CDI hoje, a comparação usa o último disponível.
  }
  return users.length;
}

// Agendamento da Vercel (vercel.json): ela chama com GET e manda o segredo CRON_SECRET.
async function vercelCronRefused(request: Request): Promise<Response | null> {
  const secret = process.env["CRON_SECRET"] ?? "";
  if (secret === "") {
    return new Response("Server configuration error", { status: 500 });
  }
  const sent = request.headers.get("authorization") ?? "";
  const { createHash, timingSafeEqual } = await import("node:crypto");
  const digest = (value: string): Buffer => createHash("sha256").update(value, "utf8").digest();
  return timingSafeEqual(digest(sent), digest(`Bearer ${secret}`))
    ? null
    : new Response("Unauthorized", { status: 401 });
}

async function runTask(request: Request): Promise<Response> {
  const task = new URL(request.url).searchParams.get("tarefa");
  if (task === "investimentos") {
    return Response.json({ asked: await refreshInvestments() });
  }
  if (task === "diario") {
    return Response.json({ users: await daily() });
  }
  return Response.json({ error: "tarefa desconhecida" }, { status: 400 });
}

export const Route = createFileRoute("/api/public/jobs/sync")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const refused = await vercelCronRefused(request);
        return refused ?? runTask(request);
      },
      POST: async ({ request }) => {
        const refused = await authenticateCronRequest(request);
        return refused ?? runTask(request);
      },
    },
  },
});
