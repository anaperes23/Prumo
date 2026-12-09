import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const MAXIMUM_BODY = 10_000;
const eventSchema = z.object({
  event: z.string().min(1).max(80),
  itemId: z.uuid().optional(),
});

const REFRESH = new Set([
  "item/created",
  "item/updated",
  "transactions/created",
  "transactions/updated",
  "transactions/deleted",
]);

function answer(status: number, received: boolean): Response {
  return Response.json({ received }, { status });
}

function readNotice(text: string): z.infer<typeof eventSchema> | null {
  try {
    const notice = eventSchema.safeParse(JSON.parse(text));
    return notice.success ? notice.data : null;
  } catch {
    return null;
  }
}

// Where Pluggy tells the app that a connected bank has news. Pluggy does not sign its notices, so
// nothing in the notice is trusted: it only names a connection, and the app then asks Pluggy
// itself, with its own keys, whose connection that is and what it holds. The answer never
// carries any data of the account.
export const Route = createFileRoute("/api/public/pluggy/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const text = await request.text();
        if (text.length > MAXIMUM_BODY) {
          return answer(413, false);
        }
        const notice = readNotice(text);
        if (notice === null) {
          return answer(400, false);
        }
        const { event, itemId } = notice;
        const pluggy = await import("@/lib/pluggy.server");
        if (!pluggy.isBankLinkReady()) {
          return answer(503, false);
        }
        if (itemId === undefined || !(REFRESH.has(event) || event === "item/deleted")) {
          return answer(200, true);
        }
        try {
          if (event === "item/deleted") {
            await pluggy.dropDeletedItem(itemId);
          } else {
            await pluggy.syncItem(itemId, null);
          }
          return answer(200, true);
        } catch {
          // Pluggy sends the notice again later when the answer is a failure.
          return answer(500, false);
        }
      },
    },
  },
});
