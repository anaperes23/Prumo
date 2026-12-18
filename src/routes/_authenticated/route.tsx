import { createFileRoute, Outlet, redirect, useLocation } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Suspense, useEffect } from "react";
import type { ReactElement } from "react";

import { LoadingScreen } from "@/components/app/loading-screen";
import { AgentBar, AppHeader } from "@/components/prumo/app-header";
import { BottomNav, Screen } from "@/components/prumo/ui";
import { supabase } from "@/integrations/supabase/client";
import { AppProvider } from "@/lib/data/app-context";
import { syncMyBanks } from "@/lib/data/banks.functions";
import { meOptions, sharingOptions } from "@/lib/data/queries";

// Telas com o menu de baixo e a barra do agente.
const TABS: ReadonlySet<string> = new Set([
  "/inicio",
  "/gastos",
  "/contas",
  "/perfil",
  "/cartoes",
  "/investimentos",
  "/atividades",
  "/compartilhar",
]);

// Telas com o topo comum (avatar, visão, sininho e abas). Perfil, Conta compartilhada e
// Atividades ficam sem ele.
const WITH_HEADER: ReadonlySet<string> = new Set([
  "/inicio",
  "/gastos",
  "/contas",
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
    const me = await context.queryClient.query(meOptions(context.userId)).catch(async () => {
      // Login sem perfil (conta apagada ou cadastro quebrado): sai e volta para a primeira tela,
      // onde a pessoa escolhe criar conta ou entrar.
      await supabase.auth.signOut();
      context.queryClient.clear();
      throw redirect({ to: "/", replace: true });
    });
    await context.queryClient.query(sharingOptions(context.userId));
    // Cadastro incompleto (inclusive contas antigas) volta para o passo que falta.
    if (me.profile.onboarding_completed_at === null) {
      throw redirect({ to: "/cadastro" });
    }
  },
  pendingComponent: LoadingScreen,
  component: AppShell,
});

const SYNC_EVERY_MS = 5 * 60 * 1000;

// Ao entrar no app, busca na Pluggy os dados mais recentes (no máximo a cada 5 min por aparelho)
// e atualiza as telas quando terminar, sem travar a navegação.
function useSyncOnEntry(userId: string): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    const key = `prumo-sync-${userId}`;
    const last = Number(localStorage.getItem(key) ?? "0");
    if (Date.now() - last < SYNC_EVERY_MS) {
      return;
    }
    localStorage.setItem(key, String(Date.now()));
    const run = async (): Promise<void> => {
      const result = await syncMyBanks({ data: { compartilhadas: true } });
      if (result.synced > 0) {
        await queryClient.invalidateQueries();
      }
    };
    run().catch(() => {
      localStorage.removeItem(key);
    });
  }, [userId, queryClient]);
}

function AppShell(): ReactElement {
  const { userId } = Route.useRouteContext();
  useSyncOnEntry(userId);
  const path = useLocation({ select: (location) => location.pathname });
  const tab = TABS.has(path) || path.startsWith("/gastos/");
  const header = WITH_HEADER.has(path) || path.startsWith("/gastos/");
  return (
    <AppProvider userId={userId}>
      <Screen nav={tab}>
        <Suspense fallback={<LoadingScreen />}>
          {header ? <AppHeader /> : null}
          <Outlet />
        </Suspense>
      </Screen>
      {tab ? (
        <Suspense fallback={null}>
          <AgentBar />
          <BottomNav />
        </Suspense>
      ) : null}
    </AppProvider>
  );
}
