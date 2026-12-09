import { createFileRoute, Outlet, redirect, useLocation } from "@tanstack/react-router";

import { BottomNav } from "@/components/app/bottom-nav";
import { LoadingScreen } from "@/components/app/loading-screen";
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

function Loading() {
  return <LoadingScreen />;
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
