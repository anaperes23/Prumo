import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Check } from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { useBankConnect } from "@/components/prumo/bank-connect";
import { Button, Glass, Initial, Problem, Screen } from "@/components/prumo/ui";
import { supabase } from "@/integrations/supabase/client";
import { isValidCpf, maskCpf } from "@/lib/core/cpf";
import type { OnboardingStep } from "@/lib/core/onboarding";
import {
  isValidEmail,
  isValidName,
  MIN_PASSWORD,
  nextSignedInStep,
  ONBOARDING_STEPS,
  passwordStrength,
  stepNumber,
} from "@/lib/core/onboarding";
import { hidePhone, maskPhone, toE164 } from "@/lib/core/phone-mask";
import { meOptions } from "@/lib/data/queries";
import { acceptTerms, finishOnboarding, saveContact, saveCpf } from "@/lib/data/profile.functions";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/cadastro")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Criar conta — Prumo" },
      { name: "description", content: "Crie sua conta no Prumo em poucos passos." },
      { property: "og:title", content: "Criar conta — Prumo" },
      { property: "og:description", content: "Crie sua conta no Prumo em poucos passos." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SignUp,
});

const FIELD =
  "h-14 w-full rounded-field border border-input bg-black/20 px-4 font-display text-xl text-foreground outline-hidden placeholder:text-suave/60 focus-visible:border-lima";

const AGENTS = [
  { id: "nick", name: "Nick", color: "bg-coral", text: "Direto ao ponto, números primeiro." },
  {
    id: "julia",
    name: "Julia",
    color: "bg-lilas",
    text: "Explica com calma e sugere próximos passos.",
  },
] as const;

const COPY: Readonly<Record<OnboardingStep, { readonly title: string; readonly hint: string }>> = {
  nome: {
    title: "Como você quer ser chamado?",
    hint: "É assim que a Julia ou o Nick vão falar com você.",
  },
  cpf: {
    title: "Qual é o seu CPF?",
    hint: "Usamos para conferir se os bancos conectados estão no seu nome. Ele fica criptografado e nunca aparece para outras pessoas.",
  },
  email: { title: "Qual é o seu e-mail?", hint: "Você entra no Prumo com ele." },
  celular: {
    title: "Qual é o seu celular?",
    hint: "Com DDD. É o número do WhatsApp para conversar com seu agente.",
  },
  senha: {
    title: "Crie uma senha",
    hint: `Pelo menos ${String(MIN_PASSWORD)} caracteres, misturando letras e números.`,
  },
  termos: {
    title: "Termos e privacidade",
    hint: "O Prumo só lê seus dados. Ninguém movimenta seu dinheiro por aqui.",
  },
  agente: {
    title: "Quem vai te acompanhar?",
    hint: "Os dois têm o mesmo acesso aos seus dados. Muda só o jeito de conversar. Dá para trocar depois no Perfil.",
  },
  banco: {
    title: "Conecte seu primeiro banco",
    hint: "Você autoriza no app do seu banco. O Prumo só lê seus dados e nunca movimenta dinheiro.",
  },
};

function useSessionUser(): { readonly userId: string | null; readonly ready: boolean } {
  const [state, setState] = useState<{ userId: string | null; ready: boolean }>({
    userId: null,
    ready: false,
  });
  useEffect(() => {
    async function load(): Promise<void> {
      const { data } = await supabase.auth.getSession();
      setState({ userId: data.session?.user.id ?? null, ready: true });
    }
    void load();
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setState({ userId: session?.user.id ?? null, ready: true });
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }, []);
  return state;
}

function SignUp(): ReactElement {
  const session = useSessionUser();
  const me = useQuery({ ...meOptions(session.userId ?? ""), enabled: session.userId !== null });
  const queryClient = useQueryClient();
  const navigate = Route.useNavigate();
  const connect = useBankConnect();

  const [step, setStep] = useState<OnboardingStep>("nome");
  const [name, setName] = useState("");
  const [cpf, setCpf] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [terms, setTerms] = useState(false);
  const [whatsapp, setWhatsapp] = useState(true);
  const [agent, setAgent] = useState<"nick" | "julia">("julia");
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState("");
  const [resumed, setResumed] = useState(false);

  // Quem já tem login continua do passo que falta.
  useEffect(() => {
    if (resumed || me.data === undefined) {
      return;
    }
    const profile = me.data.profile;
    const next = nextSignedInStep({
      displayName: profile.display_name,
      hasCpf: profile.cpf_hash !== null,
      phone: profile.phone_e164,
      acceptedTerms: me.data.acceptedTerms,
      agent: profile.agent,
      completed: profile.onboarding_completed_at !== null,
    });
    setResumed(true);
    if (next === null) {
      void navigate({ to: "/inicio", replace: true });
      return;
    }
    setName(profile.display_name ?? "");
    setStep(next);
  }, [me.data, resumed, navigate]);

  const signedIn = session.userId !== null;
  const order = ONBOARDING_STEPS.filter(
    (item) => !(signedIn && (item === "email" || item === "senha")),
  );

  function goNext(): void {
    const index = order.indexOf(step);
    const next = order[index + 1];
    if (next !== undefined) {
      setProblem("");
      setStep(next);
    }
  }

  function goBack(): void {
    const index = order.indexOf(step);
    const previous = order[index - 1];
    if (previous !== undefined) {
      setProblem("");
      setStep(previous);
    }
  }

  async function createAccount(): Promise<void> {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: { display_name: name.trim() },
        emailRedirectTo: `${window.location.origin}/confirmar-email`,
      },
    });
    if (error !== null) {
      setProblem(
        error.message.toLowerCase().includes("registered")
          ? "Já existe uma conta com esse e-mail. Entre com ela."
          : "Não deu para criar a conta agora.",
      );
      return;
    }
    if (data.session === null) {
      setProblem("Enviamos um link para o seu e-mail. Confirme e entre para continuar o cadastro.");
      return;
    }
    const userId = data.session.user.id;
    await supabase
      .from("profiles")
      .update({ display_name: name.trim(), onboarding_step: stepNumber("termos") })
      .eq("user_id", userId);
    const savedCpf = await saveCpf({ data: { cpf } });
    const savedContact = await saveContact({ data: { email, phone } });
    await queryClient.invalidateQueries();
    if (!savedCpf.ok || !savedContact.ok) {
      setProblem(savedCpf.problem ?? savedContact.problem ?? "");
      setStep(savedCpf.ok ? "celular" : "cpf");
      return;
    }
    setStep("termos");
  }

  async function advance(): Promise<void> {
    if (pending) {
      return;
    }
    setPending(true);
    setProblem("");
    try {
      if (step === "nome") {
        if (signedIn && session.userId !== null) {
          await supabase
            .from("profiles")
            .update({ display_name: name.trim() })
            .eq("user_id", session.userId);
        }
        goNext();
      } else if (step === "cpf") {
        if (signedIn) {
          const saved = await saveCpf({ data: { cpf } });
          if (!saved.ok) {
            setProblem(saved.problem ?? "");
            return;
          }
        }
        goNext();
      } else if (step === "celular") {
        if (signedIn) {
          const saved = await saveContact({ data: { phone } });
          if (!saved.ok) {
            setProblem(saved.problem ?? "");
            return;
          }
        }
        goNext();
      } else if (step === "senha") {
        await createAccount();
      } else if (step === "termos") {
        const saved = await acceptTerms({ data: { whatsapp: false } });
        if (!saved.ok) {
          setProblem(saved.problem ?? "");
          return;
        }
        goNext();
      } else if (step === "agente" && session.userId !== null) {
        await supabase
          .from("profiles")
          .update({ agent, onboarding_step: stepNumber("banco") })
          .eq("user_id", session.userId);
        if (whatsapp) {
          await acceptTerms({ data: { whatsapp: true } });
        }
        goNext();
      } else {
        goNext();
      }
    } finally {
      setPending(false);
    }
  }

  async function finish(): Promise<void> {
    await finishOnboarding();
    await queryClient.invalidateQueries();
    await navigate({ to: "/inicio", replace: true });
  }

  function valid(): boolean {
    const checks: Readonly<Record<OnboardingStep, boolean>> = {
      nome: isValidName(name),
      cpf: isValidCpf(cpf),
      email: isValidEmail(email),
      celular: toE164(phone) !== null,
      senha: password.length >= MIN_PASSWORD,
      termos: terms,
      agente: true,
      banco: true,
    };
    return checks[step];
  }

  if (!session.ready || (signedIn && !resumed)) {
    return <Screen nav={false}>{null}</Screen>;
  }

  const copy = COPY[step];
  const position = order.indexOf(step) + 1;
  const phoneShown = me.data?.profile.phone_e164 ?? toE164(phone);

  return (
    <Screen nav={false} className="px-6">
      <form
        noValidate
        className="flex min-h-dvh flex-col gap-5 pt-4 pb-6"
        onSubmit={(event) => {
          event.preventDefault();
          if (step !== "banco" && valid()) {
            void advance();
          }
        }}
      >
        <div className="flex items-center gap-3">
          {position === 1 ? (
            <Link
              to="/"
              aria-label="Voltar"
              className="-ml-2 grid size-11 place-items-center rounded-full hover:bg-accent"
            >
              <ArrowLeft className="size-5" />
            </Link>
          ) : (
            <button
              type="button"
              aria-label="Voltar"
              onClick={goBack}
              className="-ml-2 grid size-11 cursor-pointer place-items-center rounded-full hover:bg-accent"
            >
              <ArrowLeft className="size-5" />
            </button>
          )}
          <div aria-hidden="true" className="flex flex-1 gap-1">
            {order.map((item, index) => (
              <span
                key={item}
                className={cn(
                  "h-1 flex-1 rounded-full",
                  index < position ? "bg-lima" : "bg-white/15",
                )}
              />
            ))}
          </div>
          <span className="text-xs text-suave">
            {position} de {order.length}
          </span>
        </div>

        <h1 className="font-display text-[1.75rem] leading-tight font-semibold">
          <label htmlFor={step}>{copy.title}</label>
        </h1>
        <p className="text-sm text-claro">{copy.hint}</p>

        <StepBody step={step}>
          {step === "nome" ? (
            <input
              id="nome"
              autoFocus
              autoComplete="given-name"
              placeholder="Seu nome"
              className={FIELD}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
          ) : null}
          {step === "cpf" ? (
            <input
              id="cpf"
              autoFocus
              inputMode="numeric"
              placeholder="000.000.000-00"
              className={FIELD}
              value={cpf}
              onChange={(event) => {
                setCpf(maskCpf(event.target.value));
              }}
            />
          ) : null}
          {step === "email" ? (
            <input
              id="email"
              type="email"
              autoFocus
              autoComplete="email"
              placeholder="voce@email.com"
              className={FIELD}
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
              }}
            />
          ) : null}
          {step === "celular" ? (
            <input
              id="celular"
              type="tel"
              autoFocus
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="(11) 98765-4321"
              className={FIELD}
              value={phone}
              onChange={(event) => {
                setPhone(maskPhone(event.target.value));
              }}
            />
          ) : null}
          {step === "senha" ? (
            <div className="flex flex-col gap-2">
              <input
                id="senha"
                type="password"
                autoFocus
                autoComplete="new-password"
                className={FIELD}
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                }}
              />
              <span className="text-xs text-suave">
                Força:{" "}
                {passwordStrength(password) === "forte"
                  ? "forte"
                  : passwordStrength(password) === "media"
                    ? "média"
                    : "fraca"}
              </span>
            </div>
          ) : null}
          {step === "termos" ? (
            <Glass className="flex flex-col gap-3 text-sm text-claro">
              <p>
                Leia os{" "}
                <Link to="/termos" className="text-lima">
                  Termos de uso
                </Link>{" "}
                e a{" "}
                <Link to="/privacidade" className="text-lima">
                  Política de privacidade
                </Link>
                .
              </p>
              <label htmlFor="termos" className="flex cursor-pointer items-start gap-3">
                <input
                  id="termos"
                  type="checkbox"
                  className="mt-1 size-5 accent-lima"
                  checked={terms}
                  onChange={(event) => {
                    setTerms(event.target.checked);
                  }}
                />
                <span>Li e aceito os termos e a política de privacidade.</span>
              </label>
            </Glass>
          ) : null}
          {step === "agente" ? (
            <div className="flex flex-col gap-3">
              <div
                id="agente"
                role="radiogroup"
                aria-label="Agente"
                className="grid grid-cols-2 gap-3"
              >
                {AGENTS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={agent === item.id}
                    onClick={() => {
                      setAgent(item.id);
                    }}
                    className={cn(
                      "glass flex cursor-pointer flex-col items-start gap-2 rounded-card p-4 text-left",
                      agent === item.id ? "border-2 border-lima" : "border-2",
                    )}
                  >
                    <Initial name={item.name} color={item.color} size="lg" />
                    <span className="font-semibold">{item.name}</span>
                    <span className="text-xs text-suave">{item.text}</span>
                  </button>
                ))}
              </div>
              <Glass className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">Conversar pelo WhatsApp</div>
                  <div className="text-xs text-suave">
                    {phoneShown === null ? "No celular que você cadastrou" : hidePhone(phoneShown)}
                  </div>
                </div>
                <input
                  aria-label="Conversar pelo WhatsApp"
                  type="checkbox"
                  className="size-5 accent-lima"
                  checked={whatsapp}
                  onChange={(event) => {
                    setWhatsapp(event.target.checked);
                  }}
                />
              </Glass>
            </div>
          ) : null}
          {step === "banco" ? (
            <div className="flex flex-col gap-3">
              <Glass className="flex flex-col gap-2 text-sm text-claro">
                <span className="w-fit rounded-full bg-lima px-3 py-1 text-xs font-semibold text-tinta">
                  Open Finance
                </span>
                <p>Consentimento válido por 12 meses. Você revoga quando quiser em Contas.</p>
              </Glass>
              <Problem text={connect.problem} />
              <Button
                disabled={connect.pending}
                onClick={() => {
                  connect.open(null);
                }}
              >
                {connect.pending ? "Abrindo…" : "Conectar banco"}
              </Button>
              <Button
                tone="vidro"
                onClick={() => {
                  void finish();
                }}
              >
                Pular por agora
              </Button>
            </div>
          ) : null}
        </StepBody>

        <Problem text={problem} />
        {step === "banco" ? null : (
          <Button type="submit" className="mt-auto" disabled={!valid() || pending}>
            {pending ? (
              "Salvando…"
            ) : step === "agente" ? (
              `Continuar com ${agent === "nick" ? "Nick" : "Julia"}`
            ) : (
              <>
                Continuar <Check className="size-4" />
              </>
            )}
          </Button>
        )}
      </form>
    </Screen>
  );
}

function StepBody({
  step,
  children,
}: Readonly<{ step: OnboardingStep; children: ReactNode }>): ReactElement {
  return (
    <div key={step} className="flex flex-col gap-3">
      {children}
    </div>
  );
}
