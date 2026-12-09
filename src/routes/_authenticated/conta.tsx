import { createFileRoute, redirect } from "@tanstack/react-router";

// The account screen became Perfil.
export const Route = createFileRoute("/_authenticated/conta")({
  beforeLoad: () => {
    throw redirect({ to: "/perfil" });
  },
});
