import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Bell, CircleHelp, Pencil, Tag, TrendingDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

import { agentName } from "@/components/prumo/app-header";
import { Initial, Problem } from "@/components/prumo/ui";
import type { AgentMessageRow } from "@/integrations/supabase/types";
import { categoryName } from "@/lib/core/categories";
import { formatCents } from "@/lib/core/money";
import type { AgentProposal } from "@/lib/data/agent.functions";
import { decideAgentProposal, readProposal, sendToAgent } from "@/lib/data/agent.functions";
import { useApp } from "@/lib/data/app-context";
import { agentMessagesOptions } from "@/lib/data/queries";
import { shortDate } from "@/lib/data/views";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/conversa")({
  head: () => ({ meta: [{ title: "Conversa — Prumo" }] }),
  component: Conversation,
});

const SHORTCUTS = [
  { label: "Anotar", icon: Pencil, example: "Gastei 45 no mercado" },
  { label: "Categorizar", icon: Tag, example: "Muda a compra da Amazon para lazer" },
  { label: "Lembrete", icon: Bell, example: "Me lembra do aluguel todo dia 10" },
  {
    label: "Fatura",
    icon: CircleHelp,
    example: "Por que minha fatura atual está tão alta? Onde gastei mais?",
  },
  {
    label: "Investimentos",
    icon: TrendingDown,
    example: "Me fale dos meus investimentos: o que está caindo na carteira?",
  },
] as const;

function Conversation(): ReactElement {
  const app = useApp();
  const queryClient = useQueryClient();
  const name = agentName(app.me.profile.agent);
  const { data: messages } = useSuspenseQuery(agentMessagesOptions(app.userId));
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  async function refresh(): Promise<void> {
    await queryClient.invalidateQueries({ queryKey: ["agent-messages", app.userId] });
  }

  async function send(): Promise<void> {
    const message = text.trim();
    if (message === "" || busy) {
      return;
    }
    setBusy(true);
    setProblem("");
    const result = await sendToAgent({ data: { text: message } }).catch(() => ({ ok: false }));
    if (result.ok) {
      setText("");
      await refresh();
    } else {
      setProblem("A mensagem não foi enviada. Tente de novo.");
    }
    setBusy(false);
  }

  async function decide(messageId: string, accept: boolean, always: boolean): Promise<void> {
    setBusy(true);
    setProblem("");
    const result = await decideAgentProposal({ data: { messageId, accept, always } }).catch(() => ({
      ok: false,
    }));
    if (result.ok) {
      await Promise.all([
        refresh(),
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
      <div className="flex flex-col gap-3 border-b border-white/10 px-4 pb-3">
        <div className="flex items-center gap-3">
          <Link
            to="/inicio"
            aria-label="Voltar para o Início"
            className="glass grid size-11 shrink-0 place-items-center rounded-full"
          >
            <ArrowLeft className="size-5" />
          </Link>
          <Initial name={name} color={name === "Nick" ? "bg-coral" : "bg-lilas"} />
          <div className="min-w-0">
            <h1 className="font-display text-xl font-semibold">{name}</h1>
            <p className="text-xs text-suave">Assistente do Prumo · IA</p>
          </div>
        </div>
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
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
      </div>

      <div className="flex min-h-[50dvh] flex-col gap-3 px-4 py-4 pb-40">
        {messages.length === 0 ? (
          <Bubble mine={false}>
            Oi! Eu sou {name === "Nick" ? "o Nick" : "a Julia"}. Posso anotar um gasto, mudar a
            categoria de uma compra da fatura ou da conta, criar um lembrete ou tirar uma dúvida
            sobre o seu dinheiro.
          </Bubble>
        ) : null}
        {messages.map((message) => (
          <Message
            key={message.id}
            message={message}
            busy={busy}
            hidden={app.hidden}
            onDecide={(accept, always) => {
              void decide(message.id, accept, always);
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
            placeholder="Anote, categorize, peça um lembrete…"
            className="h-11 min-w-0 flex-1 rounded-full border border-vidro-borda bg-black/20 px-4 text-sm placeholder:text-suave"
          />
          <button
            type="submit"
            aria-label="Enviar"
            disabled={busy || text.trim() === ""}
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-lima text-tinta disabled:opacity-40"
          >
            <ArrowRight className="size-5" />
          </button>
        </div>
        <p className="text-[11px] leading-4 text-suave">
          {name === "Nick" ? "O Nick" : "A Julia"} é uma IA. Só muda algo depois do seu ok, e os
          valores vêm das contas do Prumo.
        </p>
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
  message: AgentMessageRow;
  busy: boolean;
  hidden: boolean;
  onDecide: (accept: boolean, always: boolean) => void;
}>): ReactElement {
  const proposal = readProposal(message.tool_calls);
  const [always, setAlways] = useState(false);
  if (message.role === "user") {
    return <Bubble mine>{message.content}</Bubble>;
  }
  if (proposal === null) {
    return <Bubble mine={false}>{message.content}</Bubble>;
  }
  return (
    <div className="glass flex max-w-[86%] flex-col gap-2.5 self-start rounded-[18px_18px_18px_4px] px-3.5 py-3">
      <div className="text-sm leading-5">{message.content}</div>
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
