import { createFileRoute } from "@tanstack/react-router";

// Management panel: asks Prumo to send a test notice, to check the path between the two.
export const Route = createFileRoute("/api/public/admin/events/test")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const panel = await import("@/lib/admin-panel.server");
        const refused = panel.refusal(request);
        if (refused !== null) {
          return refused;
        }
        const events = await import("@/lib/panel-events.server");
        const sent = await events.sendPanelEvent({
          type: "panel.test",
          userId: null,
          bankCode: null,
          fileKind: null,
        });
        return panel.success({ sent });
      },
    },
  },
});
