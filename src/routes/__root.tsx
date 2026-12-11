import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";
import { supabase } from "@/integrations/supabase/client";
import { PROFILE_MISSING } from "@/lib/data/queries";
import { createAuthSync, EMAIL_CONFIRMATION_PATH, shouldOpenAppAfterAuth } from "@/lib/auth-sync";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { z } from "zod";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Página não encontrada</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Essa tela não existe ou mudou de lugar.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Voltar ao início
          </Link>
        </div>
      </div>
    </div>
  );
}

const STALE_BUILD =
  /dynamically imported module|Importing a module script failed|Loading chunk|Failed to fetch/iu;
const RELOAD_KEY = "prumo-recarregou";
const errorSchema = z.object({ message: z.string() });

async function leaveWithoutProfile(): Promise<void> {
  await supabase.auth.signOut();
  window.location.replace("/");
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
  const parsed = errorSchema.safeParse(error);
  const detail = parsed.success ? parsed.data.message : "";
  // Depois de uma publicação nova, a aba aberta pede arquivos da versão antiga, que não existem
  // mais. Recarrega uma vez para pegar a versão nova em vez de mostrar erro.
  // Login sem perfil: sai da conta e volta para a primeira tela (criar conta ou entrar).
  useEffect(() => {
    if (detail === PROFILE_MISSING) {
      void leaveWithoutProfile();
    }
  }, [detail]);
  useEffect(() => {
    if (STALE_BUILD.test(detail) && sessionStorage.getItem(RELOAD_KEY) === null) {
      sessionStorage.setItem(RELOAD_KEY, "1");
      window.location.reload();
    }
  }, [detail]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Não foi possível abrir esta tela
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Algo deu errado do nosso lado. Tente de novo ou volte ao início.
        </p>
        {detail === "" ? null : (
          <p className="mt-2 text-xs break-words text-muted-foreground/70">Detalhe: {detail}</p>
        )}
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Tentar de novo
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Voltar ao início
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "Prumo" },
      {
        name: "description",
        content:
          "Saldos, cartões, gastos e investimentos de todos os seus bancos em um só lugar, com a Julia ou o Nick.",
      },
      { name: "author", content: "Prumo" },
      { name: "theme-color", content: "#14123a" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "format-detection", content: "telephone=no" },
      { name: "apple-mobile-web-app-title", content: "Prumo" },
      { property: "og:title", content: "Prumo" },
      {
        property: "og:description",
        content:
          "Saldos, cartões, gastos e investimentos de todos os seus bancos em um só lugar, com a Julia ou o Nick.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  useEffect(() => {
    const sync = createAuthSync({
      readSession: async () => {
        const { data, error } = await supabase.auth.getSession();
        if (error !== null) {
          throw error;
        }
        return data.session;
      },
      refresh: async (session) => {
        // Remove the previous account's cached data before showing another one.
        await queryClient.cancelQueries();
        queryClient.clear();
        const path = router.state.location.pathname;
        if (path === EMAIL_CONFIRMATION_PATH) {
          return;
        }
        if (session !== null && shouldOpenAppAfterAuth(path)) {
          await router.navigate({ to: "/inicio", replace: true });
        } else {
          await router.invalidate();
        }
      },
      onError: () => {
        // A temporary connection failure must not discard the current screen.
      },
    });
    const { data } = supabase.auth.onAuthStateChange(sync.receive);
    function checkWhenVisible(): void {
      if (document.visibilityState === "visible") {
        void sync.check();
      }
    }
    window.addEventListener("focus", checkWhenVisible);
    window.addEventListener("pageshow", checkWhenVisible);
    document.addEventListener("visibilitychange", checkWhenVisible);
    void sync.check();
    return () => {
      sync.stop();
      data.subscription.unsubscribe();
      window.removeEventListener("focus", checkWhenVisible);
      window.removeEventListener("pageshow", checkWhenVisible);
      document.removeEventListener("visibilitychange", checkWhenVisible);
    };
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <Toaster position="top-center" />
    </QueryClientProvider>
  );
}
