import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { findBank } from "@/lib/finance/banks";
import type { StatementKind } from "@/lib/finance/statements";
import type { PanelEvent, PanelEventType } from "@/lib/panel-events";
import {
  isDelivered,
  SIGNATURE_HEADER,
  signPanelEvent,
  TIMESTAMP_HEADER,
} from "@/lib/panel-events";

const TOKEN_NAME = "PRUMO_PANEL_TOKEN";
// Where the management panel (a separate project) listens for notices.
const PANEL_URL = "https://prumo-gestao.lovable.app/api/public/prumo/events";
const TIMEOUT_MS = 5000;
const FAILURE_LENGTH = 200;

export interface PanelNotice {
  readonly type: PanelEventType;
  readonly userId: string | null;
  readonly bankCode: string | null;
  readonly fileKind: StatementKind | null;
}

export interface PanelEventRecord {
  readonly id: string;
  readonly type: string;
  readonly createdAt: string;
  readonly userId: string | null;
  readonly bank: string | null;
  readonly fileKind: string | null;
  readonly delivered: boolean;
  readonly responseStatus: number | null;
  readonly failure: string | null;
}

interface Outcome {
  readonly status: number | null;
  readonly failure: string | null;
}

async function deliver(event: PanelEvent): Promise<Outcome> {
  const token = process.env[TOKEN_NAME];
  if (token === undefined || token === "") {
    return { status: null, failure: "A chave do painel não está configurada no Prumo." };
  }
  const body = JSON.stringify(event);
  const timestamp = String(Date.now());
  try {
    const response = await fetch(PANEL_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        [TIMESTAMP_HEADER]: timestamp,
        [SIGNATURE_HEADER]: signPanelEvent(body, timestamp, token),
      },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return {
      status: response.status,
      failure: response.ok ? null : `O painel respondeu ${String(response.status)}.`,
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Erro desconhecido";
    return { status: null, failure: `O painel não respondeu: ${detail}`.slice(0, FAILURE_LENGTH) };
  }
}

// Sends one notice to the panel and keeps it in the history, arrived or not. Never throws:
// the person's own action must not fail because the panel is away.
export async function sendPanelEvent(notice: PanelNotice): Promise<boolean> {
  const bank = notice.bankCode === null ? undefined : findBank(notice.bankCode);
  const event: PanelEvent = {
    id: crypto.randomUUID(),
    type: notice.type,
    occurredAt: new Date().toISOString(),
    userId: notice.userId,
    bank: bank === undefined ? null : { code: bank.code, name: bank.name },
    fileKind: notice.fileKind,
  };
  const outcome = await deliver(event);
  const delivered = isDelivered(outcome.status);
  await supabaseAdmin.from("panel_events").insert({
    id: event.id,
    type: event.type,
    user_id: event.userId,
    bank_code: bank?.code ?? null,
    file_kind: event.fileKind,
    delivered,
    response_status: outcome.status,
    failure: outcome.failure,
    created_at: event.occurredAt,
  });
  return delivered;
}

// The latest notices, newest first, for the panel's history.
export async function readPanelEvents(limit: number): Promise<Array<PanelEventRecord>> {
  const { data, error } = await supabaseAdmin
    .from("panel_events")
    .select("id, type, created_at, user_id, bank_code, file_kind, delivered, response_status, failure")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error !== null) {
    throw new Error(error.message);
  }
  return data.map((row) => ({
    id: row.id,
    type: row.type,
    createdAt: row.created_at,
    userId: row.user_id,
    bank: row.bank_code === null ? null : (findBank(row.bank_code)?.name ?? row.bank_code),
    fileKind: row.file_kind,
    delivered: row.delivered,
    responseStatus: row.response_status,
    failure: row.failure,
  }));
}

export async function deletePanelEvents(userId: string): Promise<void> {
  const { error } = await supabaseAdmin.from("panel_events").delete().eq("user_id", userId);
  if (error !== null) {
    throw new Error(error.message);
  }
}
