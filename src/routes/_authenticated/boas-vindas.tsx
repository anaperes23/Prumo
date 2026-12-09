import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { BankLink } from "@/components/app/bank-link";
import { SecretaryAvatar } from "@/components/app/bits";
import { Amount, LINK, PILL, PILL_OUTLINE, ROW } from "@/components/app/chrome";
import { LogoHorizontal } from "@/components/app/logo";
import { SecretaryReveal } from "@/components/app/secretary-reveal";
import { StatementList, StatementUpload } from "@/components/app/statement-upload";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAccount, useFeatures, useFinance, useLimit, usePlan } from "@/hooks/use-finance";
import { useProfileUpdate } from "@/hooks/use-profile";
import { profileOptions } from "@/lib/account";
import { statementEntriesOptions, statementUploadsOptions } from "@/lib/features";
import { canFinishOnboarding } from "@/lib/onboarding";
import { formatReais, formatShortDay, formatWhole } from "@/lib/format";
import type { Identity, SecretaryCode } from "@/lib/secretary";
import { isFeatureVisible } from "@/lib/shortcuts";
import {
  greeting,
  isMobileNumber,
  readSecretary,
  SECRETARIES,
  secretaryFor,
  withArticle,
} from "@/lib/secretary";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/boas-vindas")({
  head: () => ({
    meta: [
      { title: "Boas-vindas — Prumo" },
      { name: "description", content: "Prepare o Prumo em poucos passos." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Welcome,
});

type Step = "conta" | "envio" | "resultado" | "identidade" | "assistente" | "whatsapp";

const IDENTITIES: ReadonlyArray<Readonly<{ code: Identity; label: string }>> = [
  { code: "mulher", label: "Feminino" },
  { code: "homem", label: "Masculino" },
  { code: "nao_informar", label: "Prefiro não informar" },
];

const LAST_DAY = 31;
const TOP_CUTS = 3;
const CHOICE =
  "flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-card border-2 bg-card px-4 py-3 text-left text-base font-semibold";

function readIdentity(value: string | null): Identity | null {
  return IDENTITIES.find((item) => item.code === value)?.code ?? null;
}

function Welcome() {
  const { userId } = useAccount();
  const navigate = useNavigate();
  const { data: profile } = useSuspenseQuery(profileOptions(userId));
  const { data: uploaded } = useSuspenseQuery(statementEntriesOptions(userId));
  const { data: uploads } = useSuspenseQuery(statementUploadsOptions(userId));
  const finance = useFinance();
  const limit = useLimit(finance);
  const plan = usePlan(finance, limit);
  const { save, pending } = useProfileUpdate();

  const steps: ReadonlyArray<Step> = [
    "conta",
    "envio",
    "resultado",
    "identidade",
    "assistente",
    "whatsapp",
  ];
  const [position, setPosition] = useState(0);
  const [name, setName] = useState(profile.display_name);
  const [day, setDay] = useState(profile.income_day === null ? "5" : String(profile.income_day));
  const [identity, setIdentity] = useState<Identity | null>(readIdentity(profile.identity));
  const [secretary, setSecretary] = useState<SecretaryCode | null>(
    profile.secretary === null ? null : readSecretary(profile.secretary).code,
  );
  const [phone, setPhone] = useState(profile.whatsapp_number ?? "");
  const [consent, setConsent] = useState(profile.whatsapp_consent_at !== null);
  // True while the person is sending one more file after the first.
  const [adding, setAdding] = useState(false);
  // With the direct connection on, sending a file is the second way: it opens only when asked.
  const direct = isFeatureVisible(useFeatures(), "conexao");
  const [byFile, setByFile] = useState(false);

  const step = steps[position] ?? "conta";
  const dayValue = Number(day);
  const dayValid = Number.isInteger(dayValue) && dayValue >= 1 && dayValue <= LAST_DAY;
  const shown = readSecretary(secretary);
  const assigned = identity === null ? null : secretaryFor(identity);
  const phoneValid = phone.trim() === "" ? !consent : isMobileNumber(phone) && consent;
  const hasUpload = canFinishOnboarding(uploads.length);
  const next = (): void => {
    setPosition(position + 1);
  };

  function finish(): void {
    if (!hasUpload) {
      toast.error("Conecte um banco ou envie um extrato ou fatura para concluir a entrada.");
      setPosition(steps.indexOf("envio"));
      return;
    }
    const now = new Date().toISOString();
    const number = phone.trim();
    save(
      {
        identity,
        secretary: shown.code,
        whatsapp_number: number === "" ? null : number,
        whatsapp_consent_at: consent && number !== "" ? (profile.whatsapp_consent_at ?? now) : null,
        onboarding_done_at: profile.onboarding_done_at ?? now,
      },
      () => {
        void navigate({ to: "/inicio" });
      },
    );
  }

  return (
    <div className="flex min-h-dvh flex-col px-6 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <header className="flex h-12 items-center justify-between gap-3">
        {position > 0 ? (
          <button
            type="button"
            onClick={() => {
              setPosition(position - 1);
            }}
            className="h-11 cursor-pointer font-semibold underline underline-offset-4"
          >
            Voltar
          </button>
        ) : (
          <LogoHorizontal negative={false} className="h-8" />
        )}
        <span className="text-[15px] text-muted-foreground">
          Passo {String(position + 1)} de {String(steps.length)}
        </span>
      </header>

      {step === "conta" ? (
        <form
          className="flex flex-1 flex-col pt-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim() !== "" && dayValid) {
              save({ display_name: name.trim(), income_day: dayValue }, next);
            }
          }}
        >
          <h1 className="text-[32px] leading-tight font-semibold">Vamos começar</h1>
          <p className="mt-2 text-base">Duas respostas e o Prumo já faz a primeira conta.</p>
          <div className="mt-6 grid gap-1.5">
            <Label htmlFor="welcome-name">Como devo chamar você?</Label>
            <Input
              id="welcome-name"
              autoComplete="given-name"
              placeholder="Seu nome"
              className="h-14 rounded-field border-foreground bg-card text-base"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
          </div>
          <div className="mt-5 grid gap-1.5">
            <Label htmlFor="welcome-day">Dia em que o dinheiro entra</Label>
            <div className="flex items-center gap-3">
              <Input
                id="welcome-day"
                inputMode="numeric"
                className="money h-14 w-24 rounded-field border-foreground bg-card text-xl"
                value={day}
                onChange={(event) => {
                  setDay(event.target.value);
                }}
              />
              <span>de cada mês</span>
            </div>
            <p className="text-sm text-muted-foreground">
              Serve para calcular quanto cabe por dia até lá. Renda sem dia fixo? Informe a próxima
              data esperada.
            </p>
          </div>
          <p className="mt-6 border-t border-border pt-4 text-sm text-muted-foreground">
            Guardamos só o contato, o dia da renda e os arquivos que você enviar. Nunca pedimos a
            senha do seu banco.
          </p>
          <button
            type="submit"
            className={`${PILL} mt-auto`}
            disabled={pending || name.trim() === "" || !dayValid}
          >
            Continuar
          </button>
        </form>
      ) : null}

      {step === "envio" ? (
        <div className="flex flex-1 flex-col pt-6">
          <h1 className="text-[32px] leading-tight font-semibold">
            {direct ? "Conecte seu banco" : "Envie o extrato ou a fatura do último mês"}
          </h1>
          <p className="mt-2 mb-5 text-base">
            {direct
              ? "Você autoriza no próprio banco e o Prumo traz o saldo, o que entrou, o que saiu e as compras do cartão. Dá para conectar mais de um."
              : "Pode ser o extrato da conta, a fatura do cartão ou os dois: envie um arquivo de cada vez, quantos quiser. Um só já funciona."}
          </p>
          {hasUpload ? (
            <div className="mb-5 grid gap-2">
              <p className="text-sm font-semibold">
                {uploads.length === 1
                  ? "1 conta ou arquivo adicionado"
                  : `${String(uploads.length)} contas ou arquivos adicionados`}
              </p>
              <StatementList />
            </div>
          ) : null}
          {direct && !adding && !byFile ? (
            <div className="grid gap-3">
              <BankLink
                className={hasUpload ? PILL_OUTLINE : PILL}
                label={hasUpload ? "Conectar outro banco" : "Conectar meu banco"}
                onDone={() => {
                  setAdding(false);
                }}
              />
              <button
                type="button"
                className={hasUpload ? PILL_OUTLINE : `${LINK} h-11 cursor-pointer`}
                onClick={() => {
                  setByFile(true);
                  setAdding(hasUpload);
                }}
              >
                {hasUpload ? "Enviar um arquivo" : "Prefiro enviar um extrato ou fatura"}
              </button>
            </div>
          ) : null}
          {!direct && hasUpload && !adding ? (
            <button
              type="button"
              className={PILL_OUTLINE}
              onClick={() => {
                setAdding(true);
              }}
            >
              Enviar outro arquivo
            </button>
          ) : null}
          {(direct ? byFile : !hasUpload || adding) ? (
            <StatementUpload
              {...(hasUpload || direct
                ? {
                    backLabel: direct ? "Voltar para conectar o banco" : "Não enviar outro arquivo",
                    onBack: () => {
                      setAdding(false);
                      setByFile(false);
                    },
                  }
                : {})}
              onDone={() => {
                setAdding(false);
                setByFile(false);
              }}
            />
          ) : null}
          {direct && !byFile ? (
            <p className="mt-5 border-t border-border pt-4 text-sm text-muted-foreground">
              A conexão é só de leitura: o Prumo nunca movimenta o seu dinheiro. Você desconecta
              quando quiser, no Perfil.
            </p>
          ) : (
            <>
              <p className="mt-5 border-t border-border pt-4 text-[15px]">
                <strong className="font-semibold">Onde encontro?</strong> No app do banco: Extrato,
                depois Exportar ou Compartilhar, em PDF.
              </p>
              <p className="mt-3 text-sm text-muted-foreground">
                O Prumo lê só os lançamentos. Você apaga os arquivos quando quiser, no Perfil.
              </p>
            </>
          )}
          {hasUpload && !adding ? (
            <button type="button" className={`${PILL} mt-6`} onClick={next}>
              Continuar
            </button>
          ) : null}
        </div>
      ) : null}

      {step === "resultado" ? (
        <div className="flex flex-1 flex-col pt-6">
          <p className="text-[15px] text-muted-foreground">
            {hasUpload
              ? `Pronto. Li ${String(uploaded.length)} lançamentos de ${uploads.length === 1 ? "1 arquivo" : `${String(uploads.length)} arquivos`}.`
              : "Envie um extrato ou uma fatura para ver seus números."}
          </p>
          <button
            type="button"
            className={`${LINK} mt-1 h-11 w-fit cursor-pointer`}
            onClick={() => {
              setAdding(true);
              setPosition(steps.indexOf("envio"));
            }}
          >
            Enviar outro arquivo
          </button>
          <p className="mt-4 text-xl">Você pode gastar</p>
          <p>
            <Amount value={formatWhole(Math.round(limit.limit.amount))} className="text-7xl" />
          </p>
          <p className="text-xl">por dia, até {formatShortDay(limit.nextIncome)}.</p>
          {plan.possible > 0 ? (
            <div className="mt-6 border-t border-foreground pt-5">
              <p className="text-xl">E achei</p>
              <p>
                <Amount value={formatWhole(plan.possible)} className="text-7xl text-primary" />
              </p>
              <p className="text-xl">por mês que dá para cortar.</p>
              <ul className="mt-4">
                {plan.open.slice(0, TOP_CUTS).map((cut) => (
                  <li key={cut.code} className={ROW}>
                    <span className="min-w-0">{cut.name}</span>
                    <span className="money">{formatReais(cut.saving)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <button type="button" className={`${PILL} mt-auto`} onClick={next}>
            Continuar
          </button>
        </div>
      ) : null}

      {step === "identidade" ? (
        <div className="flex flex-1 flex-col pt-6">
          <h1 className="text-[32px] leading-tight font-semibold">Como você se identifica?</h1>
          <p className="mt-2 mb-6 text-base">
            Com isso o Prumo escolhe quem acompanha você: o Nick ou a Júlia. Dá para trocar quando
            quiser, no Perfil.
          </p>
          <div className="grid gap-3">
            {IDENTITIES.map((item) => (
              <button
                key={item.code}
                type="button"
                aria-pressed={identity === item.code}
                onClick={() => {
                  setIdentity(item.code);
                  setSecretary(secretaryFor(item.code));
                }}
                className={cn(CHOICE, identity === item.code ? "border-primary" : "border-border")}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`${PILL} mt-auto`}
            disabled={identity === null}
            onClick={next}
          >
            Continuar
          </button>
        </div>
      ) : null}

      {step === "assistente" ? (
        <div className="flex flex-1 flex-col pt-4">
          <h1 className="text-[28px] leading-tight font-semibold">Quem vai te acompanhar?</h1>
          <p className="mt-2 mb-4 text-[15px]">
            Os dois veem os mesmos dados e seguem as mesmas regras. Dá para trocar quando quiser, no
            Perfil.
          </p>
          {assigned === null ? (
            <div role="radiogroup" aria-label="Assistente" className="grid gap-3">
              {[SECRETARIES.nick, SECRETARIES.julia].map((option) => (
                <button
                  key={option.code}
                  type="button"
                  role="radio"
                  aria-checked={secretary === option.code}
                  onClick={() => {
                    setSecretary(option.code);
                  }}
                  className={cn(
                    "grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-4 rounded-card border-2 bg-card p-4 text-left",
                    secretary === option.code ? "border-primary" : "border-border",
                  )}
                >
                  <SecretaryAvatar code={option.code} className="size-20" />
                  <span>
                    <span className="block font-display text-2xl font-semibold">{option.name}</span>
                    <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
                      Assistente virtual
                      <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-primary">
                        IA
                      </span>
                    </span>
                    <span className="mt-2 block text-[15px] leading-relaxed">
                      “{greeting(option.code)}”
                    </span>
                  </span>
                  <span className="grid size-6 place-items-center rounded-full border-2 border-primary">
                    {secretary === option.code ? (
                      <span className="size-3 rounded-full bg-primary" />
                    ) : null}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div className="rounded-card border border-border bg-card p-5">
              <SecretaryReveal secretary={SECRETARIES[assigned]} />
              <p className="mt-4 text-center text-base leading-relaxed">“{greeting(assigned)}”</p>
            </div>
          )}
          <p className="mt-4 text-[13px] leading-relaxed text-muted-foreground">
            Nick e Júlia são assistentes de inteligência artificial, não pessoas. Nenhum dos dois
            pede senha de banco.
          </p>
          <button
            type="button"
            className={`${PILL} mt-auto`}
            disabled={secretary === null}
            onClick={next}
          >
            {secretary === null ? "Escolha um dos dois" : `Seguir com ${withArticle(shown.code)}`}
          </button>
        </div>
      ) : null}

      {step === "whatsapp" ? (
        <form
          className="flex flex-1 flex-col pt-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (!phoneValid) {
              toast.error("Informe o número com DDD (11 dígitos) e marque o aceite.");
              return;
            }
            finish();
          }}
        >
          <h1 className="text-[32px] leading-tight font-semibold">Qual é o seu WhatsApp?</h1>
          <p className="mt-2 text-base">
            Opcional. É por lá que {withArticle(shown.code)} vai falar com você. Pode deixar em
            branco e informar depois, no Perfil.
          </p>
          <div className="mt-6 grid gap-1.5">
            <Label htmlFor="welcome-phone">Número com DDD</Label>
            <Input
              id="welcome-phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="(11) 91234-5678"
              className="money h-14 rounded-field border-foreground bg-card text-xl"
              value={phone}
              onChange={(event) => {
                setPhone(event.target.value);
              }}
            />
          </div>
          <label className="mt-4 grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-3 text-[15px] leading-relaxed">
            <input
              type="checkbox"
              className="mt-0.5 size-6 accent-primary"
              checked={consent}
              onChange={(event) => {
                setConsent(event.target.checked);
              }}
            />
            <span>
              Aceito receber mensagens de {shown.name}, assistente virtual do Prumo, neste número
              pelo WhatsApp. Posso cancelar quando quiser, no Perfil.
            </span>
          </label>
          <p className="mt-4 text-sm text-muted-foreground">
            O envio pelo WhatsApp ainda não está ativo. Seu número fica guardado e nenhuma mensagem
            é enviada por enquanto.
          </p>
          <button type="submit" className={`${PILL} mt-auto`} disabled={pending}>
            Ir para o início
          </button>
          {phone.trim() === "" ? null : (
            <button
              type="button"
              className={`${LINK} mx-auto mt-2 h-11 cursor-pointer`}
              onClick={() => {
                setPhone("");
                setConsent(false);
              }}
            >
              Deixar em branco
            </button>
          )}
        </form>
      ) : null}
    </div>
  );
}
