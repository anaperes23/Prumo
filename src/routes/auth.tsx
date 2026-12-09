import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useState } from "react";
import { z } from "zod";

import { GoogleButton } from "@/components/app/google-button";
import { PhoneFrame } from "@/components/app/phone-frame";
import { supabase } from "@/integrations/supabase/client";
import { isPasswordValid, MIN_PASSWORD_LENGTH, toAccountEmail, toSmsNumber } from "@/lib/phone";
import { cn } from "@/lib/utils";

const searchSchema = z.object({ modo: z.string().optional() });
type Search = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/auth")({
  validateSearch: (search): Search => {
    const parsed = searchSchema.safeParse(search);
    return parsed.success ? parsed.data : {};
  },
  head: () => ({
    meta: [
      { title: "Entrar — Prumo" },
      { name: "description", content: "Entre ou crie sua conta no Prumo." },
      { property: "og:title", content: "Entrar — Prumo" },
      { property: "og:description", content: "Entre ou crie sua conta no Prumo." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function friendlyError(message: string): string {
  const text = message.toLowerCase();
  if (text.includes("already registered") || text.includes("already been registered")) {
    return "Já existe uma conta com esse celular. Toque em voltar e escolha “Já tenho conta”.";
  }
  if (text.includes("invalid login credentials")) {
    return "Celular ou senha incorretos. Confira e tente de novo.";
  }
  if (text.includes("weak") || text.includes("easy to guess")) {
    return "Essa senha é fácil de adivinhar. Crie outra, misturando letras e números.";
  }
  if (text.includes("banned")) {
    return "Esta conta está desativada.";
  }
  if (text.includes("rate limit") || text.includes("security purposes")) {
    return "Aguarde um minuto antes de tentar de novo.";
  }
  return "Não deu certo agora. Confira os dados e tente de novo.";
}

type Step = "nome" | "telefone" | "senha";

function stepsFor(modo: string): Array<Step> {
  return modo === "criar" ? ["nome", "telefone", "senha"] : ["telefone", "senha"];
}

function questionFor(step: Step, creating: boolean): string {
  if (step === "nome") {
    return "Como você quer ser chamado?";
  }
  if (step === "telefone") {
    return "Qual é o seu celular?";
  }
  return creating ? "Crie uma senha" : "Qual é a sua senha?";
}

function hintFor(step: Step, creating: boolean): string {
  if (step === "nome") {
    return "É assim que o seu secretário vai falar com você.";
  }
  if (step === "telefone") {
    return creating ? "Com DDD. É com ele que você entra no Prumo." : "Com DDD, o mesmo do cadastro.";
  }
  return creating
    ? `Pelo menos ${String(MIN_PASSWORD_LENGTH)} caracteres. Você usa a senha para voltar à sua conta.`
    : "A senha que você criou no cadastro.";
}

function AuthPage() {
  const { modo = "entrar" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const steps = stepsFor(modo);
  const [position, setPosition] = useState(0);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState("");

  const step = steps[Math.min(position, steps.length - 1)] ?? "telefone";
  const last = position >= steps.length - 1;
  const creating = modo === "criar";
  const number = toSmsNumber(phone);

  function switchTo(next: string): void {
    setProblem("");
    setPosition(0);
    setPassword("");
    void navigate({ to: ".", search: { modo: next }, replace: true });
  }

  function stepIsValid(): boolean {
    if (step === "nome") {
      return name.trim() !== "";
    }
    if (step === "telefone") {
      return number !== null;
    }
    return creating ? isPasswordValid(password) : password !== "";
  }

  async function enter(): Promise<void> {
    if (number === null) {
      return;
    }
    setPending(true);
    const email = toAccountEmail(number);
    const { error } = creating
      ? await supabase.auth.signUp({
          email,
          password,
          options: { data: { display_name: name.trim(), phone: number } },
        })
      : await supabase.auth.signInWithPassword({ email, password });
    if (error === null) {
      await navigate({ to: "/inicio", replace: true });
    } else {
      setProblem(friendlyError(error.message));
    }
    setPending(false);
  }

  async function advance(): Promise<void> {
    if (!stepIsValid() || pending) {
      return;
    }
    setProblem("");
    if (last) {
      await enter();
    } else {
      setPosition(position + 1);
    }
  }

  async function continueWithGoogle(): Promise<void> {
    setPending(true);
    setProblem("");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/inicio`,
      },
    });
    if (error !== null) {
      setProblem("Não foi possível entrar com o Google. Tente de novo.");
      setPending(false);
    }
  }

  const fieldClass =
    "h-14 w-full border-b-2 border-input bg-transparent font-display text-2xl font-semibold outline-hidden transition-colors placeholder:text-muted-foreground/50 focus-visible:border-primary";

  return (
    <PhoneFrame>
      <form
        noValidate
        className="flex min-h-dvh flex-col px-6 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        onSubmit={(event) => {
          event.preventDefault();
          void advance();
        }}
      >
        <div className="flex items-center gap-4">
          {position === 0 ? (
            <Link
              to="/"
              aria-label="Voltar"
              className="-ml-2 grid size-11 place-items-center rounded-full text-primary hover:bg-muted"
            >
              <ArrowLeft className="size-6" />
            </Link>
          ) : (
            <button
              type="button"
              aria-label="Voltar"
              onClick={() => {
                setProblem("");
                            setPosition(position - 1);
              }}
              className="-ml-2 grid size-11 cursor-pointer place-items-center rounded-full text-primary hover:bg-muted"
            >
              <ArrowLeft className="size-6" />
            </button>
          )}
          <div aria-hidden="true" className="flex flex-1 gap-1.5">
            {steps.map((item, index) => (
              <span
                key={item}
                className={cn(
                  "h-1 flex-1 rounded-full",
                  index <= position ? "bg-primary" : "bg-muted",
                )}
              />
            ))}
          </div>
        </div>

        <h1 className="mt-8 text-[1.75rem] leading-tight font-bold">
          <label htmlFor={step}>{questionFor(step, creating)}</label>
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">{hintFor(step, creating)}</p>

        <div className="mt-8">
          {step === "nome" ? (
            <input
              key="nome"
              id="nome"
              autoFocus
              autoComplete="given-name"
              placeholder="Seu nome"
              className={fieldClass}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
          ) : null}
          {step === "telefone" ? (
            <input
              key="telefone"
              id="telefone"
              type="tel"
              inputMode="tel"
              autoFocus
              autoComplete="tel-national"
              placeholder="(11) 98765-4321"
              className={fieldClass}
              value={phone}
              onChange={(event) => {
                setPhone(event.target.value);
              }}
            />
          ) : null}
          {step === "senha" ? (
            <input
              key="senha"
              id="senha"
              type="password"
              autoFocus
              autoComplete={creating ? "new-password" : "current-password"}
              placeholder="Sua senha"
              className={fieldClass}
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
              }}
            />
          ) : null}

          {problem === "" ? null : (
            <p
              role="alert"
              className="mt-4 rounded-field bg-alert px-3 py-2 text-sm font-medium text-alert-foreground"
            >
              {problem}
            </p>
          )}
        </div>

        <div className="mt-auto grid gap-5 pt-10">
          {position === 0 ? (
            <div className="grid gap-4">
              <GoogleButton
                disabled={pending}
                onClick={() => {
                  void continueWithGoogle();
                }}
              />
              <button
                type="button"
                onClick={() => {
                  switchTo(creating ? "entrar" : "criar");
                }}
                className="cursor-pointer text-center text-sm font-semibold text-primary"
              >
                {creating ? "Já tenho conta" : "Ainda não tenho conta"}
              </button>
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm text-muted-foreground">
              {pending ? "Aguarde…" : `Passo ${String(position + 1)} de ${String(steps.length)}`}
            </span>
            <button
              type="submit"
              aria-label={last ? "Entrar" : "Continuar"}
              disabled={!stepIsValid() || pending}
              className="grid size-16 cursor-pointer place-items-center rounded-full bg-primary text-primary-foreground shadow-soft transition-all active:scale-95 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none"
            >
              <ArrowRight className="size-7" />
            </button>
          </div>
        </div>
      </form>
    </PhoneFrame>
  );
}
