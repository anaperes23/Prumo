import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const idSchema = z.uuid();
const bodySchema = z.object({ disabled: z.boolean() });

// Management panel: disable, re-enable or delete one account. Only opens with the panel key.
export const Route = createFileRoute("/api/public/admin/users/$id")({
  server: {
    handlers: {
      PATCH: async ({ request, params }) => {
        const panel = await import("@/lib/admin-panel.server");
        const refused = panel.refusal(request);
        if (refused !== null) {
          return refused;
        }
        const id = idSchema.safeParse(params.id);
        const raw: unknown = await request.json().catch(() => null);
        const body = bodySchema.safeParse(raw);
        if (!id.success || !body.success) {
          return panel.invalid('Envie a conta e { "disabled": true } ou { "disabled": false }.');
        }
        try {
          await panel.setUserDisabled(id.data, body.data.disabled);
          return panel.success({ id: id.data, disabled: body.data.disabled });
        } catch (error) {
          return panel.failure(error instanceof Error ? error.message : "Erro desconhecido");
        }
      },
      DELETE: async ({ request, params }) => {
        const panel = await import("@/lib/admin-panel.server");
        const refused = panel.refusal(request);
        if (refused !== null) {
          return refused;
        }
        const id = idSchema.safeParse(params.id);
        if (!id.success) {
          return panel.invalid("Conta inválida.");
        }
        try {
          await panel.deleteUser(id.data);
          return panel.success({ id: id.data, deleted: true });
        } catch (error) {
          return panel.failure(error instanceof Error ? error.message : "Erro desconhecido");
        }
      },
    },
  },
});
