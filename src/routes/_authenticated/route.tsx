import { createFileRoute, Outlet, redirect, useLocation } from "@tanstack/react-router";
import { Suspense } from "react";
import type { ReactElement } from "react";

import { LoadingScreen } from "@/components/app/loading-screen";
import { BottomNav, Screen } from "@/components/prumo/ui";
import { supabase } from "@/integrations/supabase/client";
import { AppProvider } from "@/lib/data/app-context";
import { meOptions, sharingOptions } from "@/lib/data/queries";

const TABS: ReadonlySet<string> = new Set([
  "/inicio",
  "/gastos",
  "/contas",
  "/perfil",
  "/cartoes",
  "/investimentos",
]);

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (data.user === null) {
      throw redirect({ to: "/auth" });
    }
    return { userId: data.user.id };
  },
  loader: async ({ context }) => {
    const [me] = await Promise.all([
      context.queryClient.query(meOptions(context.userId)),
      context.queryClient.query(sharingOptions(context.userId)),
    ]);
    // Cadastro incompleto (inclusive contas antigas) volta para o passo que falta.
    if (me.profile.onboarding_completed_at === null) {
      throw redirect({ to: "/cadastro" });
    }
  },
  pendingComponent: LoadingScreen,
  component: AppShell,
});

function AppShell(): ReactElement {
  const { userId } = Route.useRouteContext();
  const path = useLocation({ select: (location) => location.pathname });
  const tab = TABS.has(path);
  return (
    <AppProvider userId={userId}>
      <Screen nav={tab}>
        <Suspense fallback={<LoadingScreen />}>
          <Outlet />
        </Suspense>
      </Screen>
      {tab ? <BottomNav /> : null}
    </AppProvider>
  );
}
