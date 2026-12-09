import { createFileRoute, Outlet, redirect, useLocation } from "@tanstack/react-router";

import { BottomNav } from "@/components/app/bottom-nav";
import { LogoHorizontal } from "@/components/app/logo";
import { PhoneFrame } from "@/components/app/phone-frame";
import { supabase } from "@/integrations/supabase/client";
import { profileOptions } from "@/lib/account";
import { accountContact } from "@/lib/phone";
import {
  categoriesOptions,
  cutChoicesOptions,
  featureFlagsOptions,
  goalsOptions,
  notesOptions,
  statementEntriesOptions,
  statementUploadsOptions,
} from "@/lib/features";

const WELCOME = "/boas-vindas";
// The five main screens carry the tab bar; the screens opened from them carry a way back.
const TABS: ReadonlySet<string> = new Set(["/inicio", "/poupar", "/raio-x", "/futuro", "/perfil"]);

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (data.user === null) {
      throw redirect({ to: "/auth" });
    }
    return { userId: data.user.id, email: accountContact(data.user.email, data.user.phone) };
  },
  loader: async ({ context, location }) => {
    const [profile] = await Promise.all([
      context.queryClient.ensureQueryData(profileOptions(context.userId)),
      context.queryClient.ensureQueryData(statementUploadsOptions(context.userId)),
      context.queryClient.ensureQueryData(categoriesOptions(context.userId)),
      context.queryClient.ensureQueryData(statementEntriesOptions(context.userId)),
      context.queryClient.ensureQueryData(notesOptions(context.userId)),
      context.queryClient.ensureQueryData(goalsOptions(context.userId)),
      context.queryClient.ensureQueryData(cutChoicesOptions(context.userId)),
      context.queryClient.ensureQueryData(featureFlagsOptions()),
    ]);
    // After the first login the person sets up the account before anything else.
    if (profile.onboarding_done_at === null && location.pathname !== WELCOME) {
      throw redirect({ to: WELCOME });
    }
  },
  pendingComponent: Loading,
  component: AppShell,
});

const BLOCK = "rounded-card bg-muted";

function Loading() {
  return (
    <PhoneFrame>
      <div role="status" aria-label="Buscando seus números de hoje" className="animate-pulse">
        <header className="flex h-14 items-center px-5">
          <LogoHorizontal negative={false} className="h-8" />
        </header>
        <div className="mx-5 rounded-card bg-primary p-5 text-primary-foreground">
          <p className="text-lg">Buscando seus números de hoje</p>
          <div className="mt-3 h-11 w-40 rounded-field bg-primary-foreground/25" />
          <div className="mt-3 h-4 w-56 rounded-full bg-primary-foreground/25" />
        </div>
        <div className="grid gap-3 px-5 pt-3">
          <div className={`${BLOCK} h-16`} />
          <div className="grid grid-cols-3 gap-2">
            <div className={`${BLOCK} h-24`} />
            <div className={`${BLOCK} h-24`} />
            <div className={`${BLOCK} h-24`} />
          </div>
          <div className={`${BLOCK} h-44`} />
        </div>
      </div>
    </PhoneFrame>
  );
}

function AppShell() {
  const path = useLocation({ select: (location) => location.pathname });
  const tab = TABS.has(path);
  return (
    <PhoneFrame
      className={
        tab
          ? "pb-[calc(9.5rem+env(safe-area-inset-bottom))]"
          : "pb-[calc(5.5rem+env(safe-area-inset-bottom))]"
      }
    >
      <Outlet />
      {tab ? <BottomNav /> : null}
    </PhoneFrame>
  );
}
