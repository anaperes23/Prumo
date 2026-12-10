import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

import { agentLabel } from "@/components/prumo/agent-bar";
import { AppHeader } from "@/components/prumo/app-header";
import { Initial, Problem } from "@/components/prumo/ui";
import type { AgentMode } from "@/lib/core/agent";
import { AGENT_MODES } from "@/lib/core/agent";
import { useApp } from "@/lib/data/app-context";
import { sendToAgent } from "@/lib/data/agent.functions";
import { agentMessagesOptions } from "@/lib/data/queries";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/chat")({
  head: () => ({ meta: [{ title: "Conversa — Prumo" }] }),
  component: Chat,
});

function Chat(): ReactElement {
  const app = useApp();
  const queryClient = useQueryClient();
  const agent = agentLabel(app.me.profile.agent);
  const { data: messages } = useSuspenseQuery(agentMessagesOptions(app.userId));
  const [mode, setMode] = useState<AgentMode | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const example = AGENT_MODES.find((entry) => entry.id === mode)?.example;

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  async function send(): Promise<void> {
    const message = text.trim();
    if (message === "" || sending) {
      return;
    }
    setSending(true);
    setProblem("");
    const answer = await sendToAgent({ data: { text: message, mode } });
    if (answer.ok) {
      setText("");
      setMode(null);
      await queryClient.invalidateQueries();
    } else {
      setProblem("A mensagem não foi enviada. Tente de novo.");
    }
    setSending(false);
  }

  return (
    <div className="flex min-h-[calc(100dvh-3rem)] flex-col">
      <AppHeader />
      <div className="mt-3 flex items-center gap-3 border-b border-white/10 px-4 pb-3">
        <Link
          to="/inicio"
          aria-label="Voltar para o Início"
          className="grid size-11 place-items-center rounded-full bg-white/10"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <Initial name={agent.name} color={agent.name === "Nick" ? "bg-coral" : "bg-lilas"} />
        <div>
          <div className="font-semibold">{agent.name}</div>
          <div className="text-xs text-suave">Assistente do Prumo</div>
        </div>
      </div>
      <div
        role="group"
        aria-label="O que você quer fazer"
        className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-3"
      >
        {AGENT_MODES.map((entry) => (
          <button
            key={entry.id}
            type="button"
            aria-pressed={entry.id === mode}
            onClick={() => {
              setMode(entry.id === mode ? null : entry.id);
            }}
            className={cn(
              "h-9 shrink-0 cursor-pointer rounded-full px-3.5 text-[13px]",
              entry.id === mode ? "bg-lima font-semibold text-tinta" : "border border-white/30",
            )}
          >
            {entry.name}
          </button>
        ))}
      </div>
      <div className="flex flex-1 flex-col gap-2.5 px-4 pb-4" aria-live="polite">
        {messages.length === 0 ? (
          <div className="glass max-w-[85%] self-start rounded-card rounded-bl-md p-3 text-sm leading-relaxed">
            Oi! Eu sou {agent.name === "Nick" ? "o Nick" : "a Julia"}. Posso anotar um gasto, mudar
            a categoria de uma compra da fatura ou da conta, criar lembretes e tirar dúvidas sobre
            seu dinheiro.
          </div>
        ) : null}
        {messages.map((message) => (
          <div
            key={message.id}
            className={cn(
              "max-w-[85%] rounded-card p-3 text-sm leading-relaxed whitespace-pre-line",
              message.role === "user"
                ? "self-end rounded-br-md bg-violeta"
                : "glass self-start rounded-bl-md",
            )}
          >
            {message.content}
          </div>
        ))}
        <div ref={end} />
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
        className="sticky bottom-[max(1rem,env(safe-area-inset-bottom))] mx-4 flex flex-col gap-1"
      >
        <Problem text={problem} />
        <div className="flex items-center gap-2 rounded-full border border-vidro-borda bg-tinta/90 py-1.5 pr-1.5 pl-4 backdrop-blur-xl">
          <label htmlFor="mensagem" className="sr-only">
            Mensagem para {agent.name}
          </label>
          <input
            id="mensagem"
            value={text}
            maxLength={500}
            onChange={(event) => {
              setText(event.target.value);
            }}
            placeholder={example ?? "Anote, categorize, peça um lembrete…"}
            className="h-10 flex-1 bg-transparent text-sm outline-none placeholder:text-suave"
          />
          <button
            type="submit"
            aria-label="Enviar"
            disabled={sending || text.trim() === ""}
            className="grid size-10 cursor-pointer place-items-center rounded-full bg-lima text-tinta disabled:opacity-40"
          >
            <ArrowRight className="size-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
