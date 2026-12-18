import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  Bell,
  ChevronLeft,
  CircleHelp,
  Lightbulb,
  Pencil,
  TrendingDown,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

import { AgentAvatar } from "@/components/prumo/agent-avatar";
import { AgentMarkdown } from "@/components/prumo/markdown";
import { agentName } from "@/components/prumo/app-header";
import { Problem } from "@/components/prumo/ui";
import { categoryName } from "@/lib/core/categories";
import { formatCents } from "@/lib/core/money";
import type { AgentProposal } from "@/lib/data/agent.functions";
import { decideAgentProposal, sendToAgent } from "@/lib/data/agent.functions";
import { useApp } from "@/lib/data/app-context";
import { shortDate } from "@/lib/data/views";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/conversa")({
  head: () => ({ meta: [{ title: "Conversa — Prumo" }] }),
  component: Conversation,
});

const SHORTCUTS = [
  { label: "Anotar", icon: Pencil, example: "Gastei 45 no mercado" },
  { label: "Perguntar", icon: CircleHelp, example: "Posso gastar 300 no sábado?" },
  { label: "Explicar", icon: Lightbulb, example: "Por que minha fatura está tão alta?" },
  { label: "Investimentos", icon: TrendingDown, example: "O que está caindo na minha carteira?" },
  { label: "Lembrar", icon: Bell, example: "Me lembra do aluguel dia 10" },
  { label: "Corrigir", icon: ArrowLeftRight, example: "iFood é Lazer" },
] as const;

interface ChatItem {
  readonly id: string;
  readonly role: "user" | "assistant";
  readonly content: string;
  readonly proposal: AgentProposal | null;
}

function Conversation(): ReactElement {
  const app = useApp();
  const queryClient = useQueryClient();
  const name = agentName(app.me.profile.agent);
  // A conversa vive só nesta tela: ao sair, ela é limpa (nada fica guardado).
  const [messages, setMessages] = useState<ReadonlyArray<ChatItem>>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  async function send(): Promise<void> {
    const message = text.trim();
    if (message === "" || busy) {
      return;
    }
    setBusy(true);
    setProblem("");
    const history = messages.slice(-20).map((item) => ({ role: item.role, content: item.content }));
    const mine: ChatItem = {
      id: crypto.randomUUID(),
      role: "user",
      content: message,
      proposal: null,
    };
    setMessages((current) => [...current, mine]);
    setText("");
    const result = await sendToAgent({ data: { text: message, history } }).catch(() => null);
    if (result !== null && result.ok) {
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: result.content,
          proposal: result.proposal,
        },
      ]);
    } else {
      setProblem("A mensagem não foi enviada. Tente de novo.");
    }
    setBusy(false);
  }

  async function decide(item: ChatItem, accept: boolean, always: boolean): Promise<void> {
    if (item.proposal === null) {
      return;
    }
    setBusy(true);
    setProblem("");
    const result = await decideAgentProposal({
      data: { proposal: item.proposal, accept, always },
    }).catch(() => null);
    if (result !== null && result.ok) {
      const done: AgentProposal = { ...item.proposal, status: accept ? "feita" : "descartada" };
      setMessages((current) => [
        ...current.map((entry) => (entry.id === item.id ? { ...entry, proposal: done } : entry)),
        { id: crypto.randomUUID(), role: "assistant", content: result.text, proposal: null },
      ]);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["transactions"] }),
        queryClient.invalidateQueries({ queryKey: ["spend"] }),
        queryClient.invalidateQueries({ queryKey: ["reminders", app.userId] }),
      ]);
    } else {
      setProblem("Não deu para concluir. Tente de novo.");
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-4 px-5 pt-4">
        <Link to="/inicio" className="flex w-fit items-center gap-1 py-2 text-[17px] font-semibold">
          <ChevronLeft className="size-5" />
          Início
        </Link>
        <div className="flex items-center gap-4">
          <AgentAvatar name={name} className="size-[72px] text-3xl ring-[3px] ring-lima" />
          <div className="min-w-0">
            <h1 className="font-display text-[clamp(1.6rem,8vw,2rem)] leading-tight font-semibold">
              Peça {name === "Nick" ? "ao Nick" : "à Julia"}
            </h1>
            <p className="flex items-center gap-2 text-sm text-suave">
              Assistente virtual do Prumo
              <span className="rounded-full bg-lilas/25 px-2 py-0.5 text-xs font-semibold text-lilas">
                IA
              </span>
            </p>
          </div>
        </div>
        {messages.length === 0 ? (
          <>
            <p className="text-[17px] leading-relaxed text-claro">
              {name} anota, responde, explica, cria e lembra. Antes de mudar algo, pede o seu ok.
            </p>
            <div className="grid grid-cols-2 gap-3">
              {SHORTCUTS.map((shortcut) => {
                const Icon = shortcut.icon;
                return (
                  <button
                    key={shortcut.label}
                    type="button"
                    onClick={() => {
                      setText(shortcut.example);
                    }}
                    className="glass flex min-h-[88px] min-w-0 cursor-pointer flex-col items-start gap-1.5 rounded-card px-3.5 py-3.5 text-left"
                  >
                    <span className="flex w-full min-w-0 items-center gap-1.5 font-display text-[clamp(0.85rem,3.9vw,1.125rem)] leading-tight font-semibold">
                      <Icon className="size-[1.1em] shrink-0 text-lima" />
                      <span className="min-w-0 break-words">{shortcut.label}</span>
                    </span>
                    <span className="text-sm leading-snug text-claro">{shortcut.example}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-sm leading-relaxed text-suave">
              {name} é inteligência artificial e só entende o pedido: os valores das respostas são
              calculados pelo Prumo.{" "}
              <Link to="/perfil" className="font-semibold text-lilas underline underline-offset-4">
                Trocar de assistente
              </Link>
            </p>
          </>
        ) : (
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
            {SHORTCUTS.map((shortcut) => {
              const Icon = shortcut.icon;
              return (
                <button
                  key={shortcut.label}
                  type="button"
                  onClick={() => {
                    setText(shortcut.example);
                  }}
                  className="glass flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[13px]"
                >
                  <Icon className="size-3.5 text-lima" />
                  {shortcut.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 px-4 py-4 pb-36">
        {messages.map((message) => (
          <Message
            key={message.id}
            message={message}
            busy={busy}
            hidden={app.hidden}
            onDecide={(accept, always) => {
              void decide(message, accept, always);
            }}
          />
        ))}
        <div ref={end} />
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
        className="fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-[460px] flex-col gap-2 border-t border-white/10 bg-tinta/95 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-xl"
      >
        <Problem text={problem} />
        <div className="flex items-center gap-2">
          <label htmlFor="mensagem" className="sr-only">
            Mensagem para {name === "Nick" ? "o Nick" : "a Julia"}
          </label>
          <input
            id="mensagem"
            value={text}
            maxLength={500}
            onChange={(event) => {
              setText(event.target.value);
            }}
            placeholder={`Peça ${name === "Nick" ? "ao Nick" : "à Julia"}`}
            className="h-14 min-w-0 flex-1 rounded-full border-2 border-lilas/60 bg-black/20 px-5 text-base placeholder:text-suave"
          />
          <button
            type="submit"
            aria-label="Enviar"
            disabled={busy || text.trim() === ""}
            className="grid size-14 shrink-0 cursor-pointer place-items-center rounded-full bg-lima text-tinta disabled:opacity-40"
          >
            <ArrowUp className="size-6" />
          </button>
        </div>
      </form>
    </div>
  );
}

function Bubble({
  mine,
  children,
}: Readonly<{
  mine: boolean;
  children: ReactElement | string | Array<ReactElement | string>;
}>): ReactElement {
  return (
    <div
      className={cn(
        "max-w-[86%] px-3.5 py-2.5 text-sm leading-5",
        mine
          ? "self-end rounded-[18px_18px_4px_18px] bg-violeta"
          : "glass self-start rounded-[18px_18px_18px_4px]",
      )}
    >
      {children}
    </div>
  );
}

function Message({
  message,
  busy,
  hidden,
  onDecide,
}: Readonly<{
  message: ChatItem;
  busy: boolean;
  hidden: boolean;
  onDecide: (accept: boolean, always: boolean) => void;
}>): ReactElement {
  const proposal = message.proposal;
  const [always, setAlways] = useState(false);
  if (message.role === "user") {
    return <Bubble mine>{message.content}</Bubble>;
  }
  if (proposal === null) {
    return (
      <Bubble mine={false}>
        <AgentMarkdown text={message.content} />
      </Bubble>
    );
  }
  return (
    <div className="glass flex max-w-[86%] flex-col gap-2.5 self-start rounded-[18px_18px_18px_4px] px-3.5 py-3">
      <div className="text-sm leading-5">
        <AgentMarkdown text={message.content} />
      </div>
      <ProposalCard proposal={proposal} hidden={hidden} />
      {proposal.action === "categorizar" && proposal.status === "proposta" ? (
        <label className="flex items-center gap-2 text-xs text-claro">
          <input
            type="checkbox"
            checked={always}
            onChange={(event) => {
              setAlways(event.target.checked);
            }}
            className="size-4 accent-lima"
          />
          Fazer o mesmo nas próximas dessa loja
        </label>
      ) : null}
      {proposal.status === "proposta" ? (
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onDecide(true, always);
            }}
            className="h-9 cursor-pointer rounded-full bg-lima px-4 text-[13px] font-semibold text-tinta disabled:opacity-40"
          >
            {proposal.action === "lembrete"
              ? "Criar lembrete"
              : proposal.action === "categorizar"
                ? "Mudar"
                : "Confirmar"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              onDecide(false, false);
            }}
            className="h-9 cursor-pointer rounded-full border border-white/30 px-4 text-[13px] disabled:opacity-40"
          >
            Agora não
          </button>
        </div>
      ) : (
        <span className={cn("text-xs", proposal.status === "feita" ? "text-lima" : "text-suave")}>
          {proposal.status === "feita" ? "Feito" : "Descartado"}
        </span>
      )}
    </div>
  );
}

function ProposalCard({
  proposal,
  hidden,
}: Readonly<{ proposal: AgentProposal; hidden: boolean }>): ReactElement {
  const money = (cents: number): string => (hidden ? "R$ •••" : formatCents(cents));
  if (proposal.action === "lembrete") {
    return (
      <div className="flex items-center gap-2.5 rounded-field bg-black/20 px-3 py-2.5">
        <Bell className="size-[18px] text-lima" />
        <div>
          <div className="text-[13px] font-semibold">{proposal.title}</div>
          <div className="text-xs text-suave">
            {proposal.monthlyDay === null
              ? `${shortDate(proposal.date)} · 09:00`
              : `Todo dia ${String(proposal.monthlyDay)} · 09:00`}
          </div>
        </div>
      </div>
    );
  }
  if (proposal.action === "categorizar") {
    return (
      <div className="flex flex-col gap-2 rounded-field bg-black/20 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold">{proposal.description}</div>
            <div className="text-xs text-suave">{shortDate(proposal.date)}</div>
          </div>
          <div className="font-display text-[15px] font-semibold">
            {money(proposal.amountCents)}
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-xs">
          <span className="rounded-full bg-white/10 px-2.5 py-1 text-suave line-through">
            {categoryName(proposal.fromCategoryId)}
          </span>
          <ArrowRight className="size-3.5 text-suave" />
          <span className="rounded-full bg-lilas px-2.5 py-1 font-semibold text-tinta">
            {categoryName(proposal.categoryId)}
          </span>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-center justify-between gap-2 rounded-field bg-black/20 px-3 py-2.5">
      <div className="min-w-0">
        <div className="truncate text-[13px] font-semibold">{proposal.description}</div>
        <div className="text-xs text-suave">
          {categoryName(proposal.categoryId)} · {shortDate(proposal.date)}
        </div>
      </div>
      <div className="font-display text-[15px] font-semibold">{money(proposal.amountCents)}</div>
    </div>
  );
}
