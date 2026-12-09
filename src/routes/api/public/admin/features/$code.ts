import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { isFeatureCode } from "@/lib/shortcuts";

const bodySchema = z.object({ enabled: z.boolean() });

// Management panel: show or hide one feature for everyone. Only opens with the panel key.
export const Route = createFileRoute("/api/public/admin/features/$code")({
  server: {
    handlers: {
      PATCH: async ({ request, params }) => {
        const panel = await import("@/lib/admin-panel.server");
        const refused = panel.refusal(request);
        if (refused !== null) {
          return refused;
        }
        const raw: unknown = await request.json().catch(() => null);
        const body = bodySchema.safeParse(raw);
        const { code } = params;
        if (!isFeatureCode(code) || !body.success) {
          return panel.invalid(
            'Envie uma funcionalidade existente e { "enabled": true } ou { "enabled": false }.',
          );
        }
        try {
          return panel.success(await panel.setFeature(code, body.data.enabled));
        } catch (error) {
          return panel.failure(error instanceof Error ? error.message : "Erro desconhecido");
        }
      },
    },
  },
});
