import { createFileRoute, redirect } from "@tanstack/react-router";

// Investments moved into the Futuro tab.
export const Route = createFileRoute("/_authenticated/investimentos")({
  beforeLoad: () => {
    throw redirect({ to: "/futuro", search: { aba: "investimentos" } });
  },
});
