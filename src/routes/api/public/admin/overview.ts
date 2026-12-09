import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const daysSchema = z.coerce.number().int().min(1).max(365);

// Management panel: totals, visits and most used screens. Only opens with the panel key.
export const Route = createFileRoute("/api/public/admin/overview")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const panel = await import("@/lib/admin-panel.server");
        const refused = panel.refusal(request);
        if (refused !== null) {
          return refused;
        }
        const days = daysSchema.safeParse(new URL(request.url).searchParams.get("days") ?? "30");
        if (!days.success) {
          return panel.invalid("O período deve ser de 1 a 365 dias.");
        }
        try {
          return panel.success(await panel.readOverview(days.data));
        } catch (error) {
          return panel.failure(error instanceof Error ? error.message : "Erro desconhecido");
        }
      },
    },
  },
});
