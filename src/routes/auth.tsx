import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import type { ReactElement } from "react";

import { GoogleButton } from "@/components/app/google-button";
import { Button, Problem, Screen } from "@/components/prumo/ui";
import { supabase } from "@/integrations/supabase/client";
import { isValidEmail } from "@/lib/core/onboarding";
import { toE164 } from "@/lib/core/phone-mask";
import { toAccountEmail } from "@/lib/phone";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — Prumo" },
      { name: "description", content: "Entre na sua conta Prumo." },
      { property: "og:title", content: "Entrar — Prumo" },
      { property: "og:description", content: "Entre na sua conta Prumo." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SignIn,
});

function friendlyError(message: string): string {
  const text = message.toLowerCase();
  if (text.includes("invalid login credentials")) {
    return "E-mail, celular ou senha incorretos.";
  }
  if (text.includes("email not confirmed")) {
    return "Confirme seu e-mail pelo link que enviamos e tente de novo.";
  }
  if (text.includes("rate limit") || text.includes("security purposes")) {
    return "Aguarde um minuto antes de tentar de novo.";
  }
  return "Não deu certo agora. Confira os dados e tente de novo.";
}

// Contas antigas entram com o celular (endereço interno); as novas, com e-mail.
function loginAddress(text: string): string | null {
  const trimmed = text.trim();
  if (isValidEmail(trimmed)) {
    return trimmed.toLowerCase();
  }
  const phone = toE164(trimmed);
  return phone === null ? null : toAccountEmail(phone);
}

const FIELD =
  "h-12 w-full rounded-field border border-input bg-black/20 px-4 text-base text-foreground outline-hidden placeholder:text-suave focus-visible:border-lima";

function SignIn(): ReactElement {
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState("");
  const navigate = Route.useNavigate();

  async function enter(): Promise<void> {
    const email = loginAddress(login);
    if (email === null || password === "") {
      setProblem("Digite seu e-mail (ou celular) e a senha.");
      return;
    }
    setPending(true);
    setProblem("");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setPending(false);
    if (error === null) {
      await navigate({ to: "/inicio", replace: true });
    } else {
      setProblem(friendlyError(error.message));
    }
  }

  async function google(): Promise<void> {
    setPending(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/inicio` },
    });
    if (error !== null) {
      setProblem("Não foi possível entrar com o Google.");
      setPending(false);
    }
  }

  return (
    <Screen nav={false} className="px-6">
      <form
        noValidate
        className="flex flex-1 flex-col gap-5 pt-4"
        onSubmit={(event) => {
          event.preventDefault();
          void enter();
        }}
      >
        <Link
          to="/"
          aria-label="Voltar"
          className="-ml-2 grid size-11 place-items-center rounded-full hover:bg-accent"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <h1 className="font-display text-[clamp(1.45rem,6.5vw,1.75rem)] font-semibold">Entrar no Prumo</h1>
        <div className="flex flex-col gap-2">
          <label htmlFor="login" className="text-sm text-suave">
            E-mail ou celular
          </label>
          <input
            id="login"
            autoComplete="username"
            className={FIELD}
            value={login}
            onChange={(event) => {
              setLogin(event.target.value);
            }}
          />
        </div>
        <div className="flex flex-col gap-2">
          <label htmlFor="senha" className="text-sm text-suave">
            Senha
          </label>
          <input
            id="senha"
            type="password"
            autoComplete="current-password"
            className={FIELD}
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
            }}
          />
        </div>
        <Problem text={problem} />
        <Button type="submit" disabled={pending}>
          {pending ? "Entrando…" : "Entrar"}
        </Button>
        <GoogleButton
          disabled={pending}
          onClick={() => {
            void google();
          }}
        />
        <p className="mt-auto pb-4 text-center text-sm text-suave">
          Ainda não tem conta?{" "}
          <Link to="/cadastro" className="text-lima">
            Criar conta
          </Link>
        </p>
      </form>
    </Screen>
  );
}
