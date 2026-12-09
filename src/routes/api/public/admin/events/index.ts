import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const limitSchema = z.coerce.number().int().min(1).max(200);

// Management panel: the notices Prumo sent and whether each one arrived. Only opens with the panel key.
export const Route = createFileRoute("/api/public/admin/events/")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const panel = await import("@/lib/admin-panel.server");
        const refused = panel.refusal(request);
        if (refused !== null) {
          return refused;
        }
        const limit = limitSchema.safeParse(new URL(request.url).searchParams.get("limit") ?? "50");
        if (!limit.success) {
          return panel.invalid("A quantidade deve ser de 1 a 200 avisos.");
        }
        try {
          const events = await import("@/lib/panel-events.server");
          return panel.success({ events: await events.readPanelEvents(limit.data) });
        } catch (error) {
          return panel.failure(error instanceof Error ? error.message : "Erro desconhecido");
        }
      },
    },
  },
});
