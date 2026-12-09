import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { PhoneFrame } from "@/components/app/phone-frame";
import { supabase } from "@/integrations/supabase/client";

const DESCRIPTION = "Confirmação do e-mail da sua conta Prumo, sem abrir o aplicativo novamente.";

export const Route = createFileRoute("/confirmar-email")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Confirmação de e-mail — Prumo" },
      { name: "description", content: DESCRIPTION },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Confirmação de e-mail — Prumo" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EmailConfirmation,
});

function EmailConfirmation() {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    async function finish(): Promise<void> {
      // Initialization consumes the confirmation link and broadcasts SIGNED_IN
      // through the auth client's existing same-origin channel before this read.
      const { data, error } = await supabase.auth.getUser();
      if (!active) {
        return;
      }
      if (error !== null || data.user?.email_confirmed_at === undefined) {
        setFailed(true);
        return;
      }
      // No navigation or app screen here. Browsers may refuse to close a tab
      // opened by an email app; in that case it remains empty.
      window.close();
    }
    void finish().catch(() => {
      if (active) {
        setFailed(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  if (!failed) {
    return null;
  }
  return (
    <PhoneFrame className="grid place-items-center px-6">
      <p role="alert" className="text-center text-sm text-muted-foreground">
        Não foi possível confirmar este link. Peça um novo e-mail na tela do Prumo que já está
        aberta.
      </p>
    </PhoneFrame>
  );
}
