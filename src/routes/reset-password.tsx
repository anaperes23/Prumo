import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { LogoHorizontal } from "@/components/app/logo";
import { PhoneFrame } from "@/components/app/phone-frame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Nova senha — Prumo" },
      { name: "description", content: "Crie uma nova senha para a sua conta no Prumo." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Nova senha — Prumo" },
      { property: "og:description", content: "Crie uma nova senha para a sua conta." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

const MINIMUM_PASSWORD = 8;

function ResetPassword() {
  const navigate = useNavigate();
  const [stage, setStage] = useState<"verificando" | "pronto" | "invalido">("verificando");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const fromRecoveryLink = window.location.hash.includes("type=recovery");
    async function check(): Promise<void> {
      const { data } = await supabase.auth.getSession();
      setStage(fromRecoveryLink || data.session !== null ? "pronto" : "invalido");
    }
    void check();
  }, []);

  async function save(): Promise<void> {
    setPending(true);
    setFailed(false);
    const { error } = await supabase.auth.updateUser({ password });
    setPending(false);
    if (error !== null) {
      setFailed(true);
      return;
    }
    toast.success("Senha alterada");
    await navigate({ to: "/inicio", replace: true });
  }

  return (
    <PhoneFrame className="px-6 pt-10 pb-10">
      <LogoHorizontal negative={false} className="mb-8 h-10" />
      <h1 className="text-[28px] leading-[34px] font-semibold">Criar nova senha</h1>
      {stage === "verificando" ? (
        <p className="mt-3 text-sm text-muted-foreground">Conferindo o link…</p>
      ) : null}
      {stage === "invalido" ? (
        <div className="mt-3 grid gap-5">
          <p className="text-sm text-muted-foreground">
            Esse link não vale mais. Entre com o seu celular.
          </p>
          <Link
            to="/auth"
            search={{ modo: "entrar" }}
            className="grid h-12 place-items-center rounded-full bg-primary text-base font-semibold text-primary-foreground"
          >
            Ir para a entrada
          </Link>
        </div>
      ) : null}
      {stage === "pronto" ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
          className="mt-6 grid gap-4"
        >
          <div className="grid gap-1.5">
            <Label htmlFor="new-password">Nova senha</Label>
            <Input
              id="new-password"
              type="password"
              required
              minLength={MINIMUM_PASSWORD}
              autoComplete="new-password"
              className="h-12 rounded-field bg-card"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
              }}
            />
            <p className="text-xs text-muted-foreground">Pelo menos 8 caracteres.</p>
          </div>
          {failed ? (
            <p role="status" className="rounded-card bg-alert px-4 py-3 text-sm text-foreground">
              Não foi possível salvar. Tente outra senha ou peça um novo link.
            </p>
          ) : null}
          <Button type="submit" disabled={pending} className="h-12 rounded-full text-base">
            {pending ? "Salvando…" : "Salvar nova senha"}
          </Button>
        </form>
      ) : null}
    </PhoneFrame>
  );
}
