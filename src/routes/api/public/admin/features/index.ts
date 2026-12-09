import { createFileRoute } from "@tanstack/react-router";

// Management panel: every feature switch and its current value. Only opens with the panel key.
export const Route = createFileRoute("/api/public/admin/features/")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const panel = await import("@/lib/admin-panel.server");
        const refused = panel.refusal(request);
        if (refused !== null) {
          return refused;
        }
        try {
          return panel.success({ features: await panel.readFeatures() });
        } catch (error) {
          return panel.failure(error instanceof Error ? error.message : "Erro desconhecido");
        }
      },
    },
  },
});
