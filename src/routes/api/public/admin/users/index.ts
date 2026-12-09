import { createFileRoute } from "@tanstack/react-router";

// Management panel: every account with its banks and last access. Only opens with the panel key.
export const Route = createFileRoute("/api/public/admin/users/")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const panel = await import("@/lib/admin-panel.server");
        const refused = panel.refusal(request);
        if (refused !== null) {
          return refused;
        }
        try {
          return panel.success({ users: await panel.readUsers() });
        } catch (error) {
          return panel.failure(error instanceof Error ? error.message : "Erro desconhecido");
        }
      },
    },
  },
});
