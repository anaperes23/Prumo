import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const MAXIMUM_BODY = 50_000;
const noticeSchema = z.object({
  event: z.string().min(1).max(80),
  eventId: z.string().min(1).max(120).optional(),
  itemId: z.string().min(1).max(80).optional(),
  transactionIds: z.array(z.string().max(80)).max(5000).optional(),
});
type Notice = z.infer<typeof noticeSchema>;

const SYNC_EVENTS = new Set([
  "item/created",
  "item/updated",
  "item/login_succeeded",
  "transactions/created",
  "transactions/updated",
]);
const STATUS_EVENTS = new Set([
  "item/error",
  "item/waiting_user_input",
  "item/waiting_user_action",
]);

function answer(status: number): Response {
  return Response.json({ received: status < 400 }, { status });
}

function readNotice(text: string): Notice | null {
  try {
    const parsed = noticeSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

// A Pluggy avisa que um banco mudou. Nada do aviso é confiável: ele só nomeia o item,
// e o servidor pergunta à própria Pluggy de quem é e o que tem. Cada eventId é tratado uma vez.
export const Route = createFileRoute("/api/public/pluggy/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const text = await request.text();
        if (text.length > MAXIMUM_BODY) {
          return answer(413);
        }
        const notice = readNotice(text);
        if (notice === null) {
          return answer(400);
        }
        const pluggy = await import("@/lib/server/pluggy.server");
        if (!pluggy.isPluggyReady()) {
          return answer(503);
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const eventId =
          notice.eventId ?? `${notice.event}:${notice.itemId ?? ""}:${String(Date.now())}`;
        const { error: duplicate } = await supabaseAdmin.from("webhook_events").insert({
          event_id: eventId,
          event: notice.event,
          item_id: notice.itemId ?? null,
          payload: {
            event: notice.event,
            itemId: notice.itemId ?? null,
            count: notice.transactionIds?.length ?? 0,
          },
        });
        if (duplicate !== null) {
          return answer(200);
        }
        const sync = await import("@/lib/server/sync.server");
        let failure: string | null = null;
        try {
          if (notice.itemId !== undefined) {
            if (notice.event === "item/deleted") {
              await sync.dropItem(notice.itemId);
            } else if (notice.event === "transactions/deleted") {
              await sync.deleteTransactions(notice.transactionIds ?? []);
            } else if (SYNC_EVENTS.has(notice.event)) {
              await sync.syncItem(notice.itemId, "webhook", null);
            } else if (STATUS_EVENTS.has(notice.event)) {
              const item = await pluggy.fetchItem(notice.itemId);
              if (item !== null) {
                await supabaseAdmin
                  .from("pluggy_items")
                  .update({ status: item.status, execution_status: item.executionStatus ?? null })
                  .eq("id", notice.itemId);
              }
            }
          }
        } catch (error) {
          failure = error instanceof Error ? error.message : "erro";
        }
        await supabaseAdmin
          .from("webhook_events")
          .update({ processed_at: new Date().toISOString(), error: failure })
          .eq("event_id", eventId);
        return answer(failure === null ? 200 : 500);
      },
    },
  },
});
