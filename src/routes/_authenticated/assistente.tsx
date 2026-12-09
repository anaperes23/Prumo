import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import type { LucideIcon } from "lucide-react";
import {
  ArrowLeftRight,
  ArrowUp,
  Bell,
  CircleHelp,
  Flag,
  Lightbulb,
  Pencil,
  X,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { SecretaryAvatar } from "@/components/app/bits";
import { BackBar, Caps, LINK, PILL, PILL_OUTLINE } from "@/components/app/chrome";
import { useAccount, useFinance, useLimit } from "@/hooks/use-finance";
import { supabase } from "@/integrations/supabase/client";
import { profileOptions } from "@/lib/account";
import { readRequest } from "@/lib/assistant.functions";
import { categoriesOptions, check, goalsOptions, notesOptions } from "@/lib/features";
import type { Action, Reply } from "@/lib/finance/requests";
import { replyFor } from "@/lib/finance/requests";
import { formatShortDay } from "@/lib/format";
import { readSecretary, toSecretary } from "@/lib/secretary";
import { cn } from "@/lib/utils";

const searchSchema = z.object({ pedido: z.string().optional() });
type Search = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/_authenticated/assistente")({
  validateSearch: (raw): Search => {
    const parsed = searchSchema.safeParse(raw);
    return parsed.success ? parsed.data : {};
  },
  head: () => ({
    meta: [
      { title: "Peça ao assistente — Prumo" },
      {
        name: "description",
        content: "Anote gastos, crie metas e tire dúvidas com o assistente virtual do Prumo.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Assistant,
});

interface Example {
  readonly icon: LucideIcon;
  readonly name: string;
  readonly text: string;
}

const EXAMPLES: ReadonlyArray<Example> = [
  { icon: Pencil, name: "Anotar", text: "Gastei 45 no mercado" },
  { icon: CircleHelp, name: "Perguntar", text: "Posso gastar 300 no sábado?" },
  { icon: Lightbulb, name: "Explicar", text: "Por que o mercado subiu?" },
  { icon: Flag, name: "Criar", text: "Meta de 3 mil até julho" },
  { icon: Bell, name: "Lembrar", text: "Me lembra do aluguel dia 10" },
  { icon: ArrowLeftRight, name: "Corrigir", text: "iFood é Lazer" },
];

const MAXIMUM_TEXT = 300;
const MAXIMUM_MERCHANTS = 80;

type Stage = "aberto" | "feito" | "recusado";

interface Exchange {
  readonly asked: string;
  readonly reply: Reply;
  readonly stage: Stage;
  // What to remove if the person undoes the change.
  readonly undo: Readonly<{ table: "assistant_notes" | "money_goals"; id: string }> | null;
}

async function perform(action: Action, userId: string): Promise<Exchange["undo"]> {
  switch (action.kind) {
    case "gasto": {
      const { data, error } = await supabase
        .from("assistant_notes")
        .insert({
          kind: "gasto",
          text: action.text,
          amount: action.amount,
          category: action.category,
          day: action.day,
        })
        .select("id")
        .single();
      check(error);
      return data === null ? null : { table: "assistant_notes", id: data.id };
    }
    case "lembrete": {
      const { data, error } = await supabase
        .from("assistant_notes")
        .insert({ kind: "lembrete", text: action.text, day: action.day })
        .select("id")
        .single();
      check(error);
      return data === null ? null : { table: "assistant_notes", id: data.id };
    }
    case "meta": {
      const { data, error } = await supabase
        .from("money_goals")
        .insert({ name: action.name, target: action.target, monthly: action.monthly })
        .select("id")
        .single();
      check(error);
      return data === null ? null : { table: "money_goals", id: data.id };
    }
    case "categoria": {
      const { error } = await supabase
        .from("category_overrides")
        .upsert({ user_id: userId, merchant: action.merchant, category: action.category });
      check(error);
      return null;
    }
    default: {
      return action;
    }
  }
}

function Assistant() {
  const { pedido } = Route.useSearch();
  const { userId } = useAccount();
  const queryClient = useQueryClient();
  const finance = useFinance();
  const limit = useLimit(finance);
  const { data: profile } = useSuspenseQuery(profileOptions(userId));
  const { data: notes } = useSuspenseQuery(notesOptions(userId));
  const read = useServerFn(readRequest);
  const [text, setText] = useState(pedido ?? "");
  const [exchange, setExchange] = useState<Exchange | null>(null);
  const secretary = readSecretary(profile.secretary);
  const reminders = notes.filter((note) => note.kind === "lembrete");

  async function refresh(): Promise<void> {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: notesOptions(userId).queryKey }),
      queryClient.invalidateQueries({ queryKey: goalsOptions(userId).queryKey }),
      queryClient.invalidateQueries({ queryKey: categoriesOptions(userId).queryKey }),
    ]);
  }

  const ask = useMutation({
    mutationFn: async (asked: string) => {
      const merchants = [...new Set(finance.entries.map((entry) => entry.merchant))].slice(
        0,
        MAXIMUM_MERCHANTS,
      );
      const result = await read({ data: { text: asked, merchants } });
      return { asked, parsed: result.parsed };
    },
    onSuccess: ({ asked, parsed }) => {
      if (parsed === null) {
        toast.error("Não consegui ler o pedido agora. Tente de novo.");
        return;
      }
      setExchange({
        asked,
        reply: replyFor(parsed, { today: finance.today, limit, entries: finance.entries }),
        stage: "aberto",
        undo: null,
      });
      setText("");
    },
    onError: () => {
      toast.error("Não consegui ler o pedido agora. Tente de novo.");
    },
  });

  const confirm = useMutation({
    mutationFn: (action: Action) => perform(action, userId),
    onSuccess: async (undo) => {
      await refresh();
      setExchange((current) => (current === null ? null : { ...current, stage: "feito", undo }));
    },
    onError: () => {
      toast.error("Não foi possível salvar. Tente de novo.");
    },
  });

  const remove = useMutation({
    mutationFn: async (
      target: Readonly<{ table: "assistant_notes" | "money_goals"; id: string }>,
    ) => {
      const { error } = await supabase.from(target.table).delete().eq("id", target.id);
      check(error);
    },
    onSuccess: async () => {
      await refresh();
      setExchange((current) => (current === null ? null : { ...current, stage: "recusado" }));
    },
    onError: () => {
      toast.error("Não foi possível desfazer.");
    },
  });

  function send(): void {
    const asked = text.trim().slice(0, MAXIMUM_TEXT);
    if (asked !== "" && !ask.isPending) {
      ask.mutate(asked);
    }
  }

  return (
    <>
      <BackBar
        to="/inicio"
        label="Início"
      />
      <main className="px-5 pb-24">
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
          <SecretaryAvatar code={secretary.code} className="size-14" />
          <div className="min-w-0">
            <h1 className="text-[26px] leading-tight font-semibold">
              Peça {toSecretary(secretary.code)}
            </h1>
            <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
              Assistente virtual do Prumo
              <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-primary">
                IA
              </span>
            </p>
          </div>
        </div>
        <p className="mt-3 text-[15px] leading-relaxed">
          {secretary.name} anota, responde, explica, cria e lembra. Antes de mudar algo, pede o seu
          ok.
        </p>

        <ul className="mt-4 grid grid-cols-2 gap-2">
          {EXAMPLES.map((example) => (
            <li key={example.name}>
              <button
                type="button"
                onClick={() => {
                  setText(example.text);
                }}
                className={cn(
                  "h-full w-full cursor-pointer rounded-card border border-border bg-card p-3 text-left",
                  text === example.text ? "border-primary bg-primary text-primary-foreground" : "",
                )}
              >
                <span className="flex items-center gap-2 font-display font-semibold">
                  <example.icon className="size-4" />
                  {example.name}
                </span>
                <span className="mt-0.5 block text-[13px] leading-snug">{example.text}</span>
              </button>
            </li>
          ))}
        </ul>

        {exchange === null ? null : (
          <section aria-live="polite" className="mt-5 grid gap-3">
            <p className="ml-auto max-w-[85%] rounded-card bg-secondary px-4 py-2.5 text-[15px]">
              {exchange.asked}
            </p>
            <div>
              <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
                <SecretaryAvatar code={secretary.code} className="size-6 ring-0" />
                {secretary.name}
              </p>
              <p className="mt-2 text-base leading-relaxed">{exchange.reply.answer}</p>
              {exchange.reply.detail === "" ? null : (
                <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                  {exchange.reply.detail}
                </p>
              )}
            </div>
            {exchange.stage === "aberto" && exchange.reply.action !== null ? (
              <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <button
                  type="button"
                  className={cn(PILL, "h-12")}
                  disabled={confirm.isPending}
                  onClick={() => {
                    if (exchange.reply.action !== null) {
                      confirm.mutate(exchange.reply.action);
                    }
                  }}
                >
                  {exchange.reply.button}
                </button>
                <button
                  type="button"
                  className={PILL_OUTLINE}
                  disabled={confirm.isPending}
                  onClick={() => {
                    setExchange({ ...exchange, stage: "recusado" });
                  }}
                >
                  Agora não
                </button>
              </div>
            ) : null}
            {exchange.stage === "feito" ? (
              <p className="text-[15px]">
                <strong className="font-semibold">Feito.</strong>{" "}
                {exchange.undo === null ? null : (
                  <button
                    type="button"
                    disabled={remove.isPending}
                    onClick={() => {
                      if (exchange.undo !== null) {
                        remove.mutate(exchange.undo);
                      }
                    }}
                    className={`${LINK} cursor-pointer`}
                  >
                    Desfazer
                  </button>
                )}
              </p>
            ) : null}
            {exchange.stage === "recusado" ? (
              <p className="text-[15px]">Tudo bem, não mudei nada.</p>
            ) : null}
          </section>
        )}

        {reminders.length > 0 ? (
          <section className="mt-7">
            <Caps className="mb-1">Lembretes guardados</Caps>
            <ul>
              {reminders.map((note) => (
                <li
                  key={note.id}
                  className="flex items-center justify-between gap-3 border-t border-border py-2"
                >
                  <span className="min-w-0 text-[15px]">
                    {note.text}{" "}
                    <span className="text-[13px] text-muted-foreground">
                      · {formatShortDay(note.day)}
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Apagar o lembrete ${note.text}`}
                    disabled={remove.isPending}
                    onClick={() => {
                      remove.mutate({ table: "assistant_notes", id: note.id });
                    }}
                    className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full"
                  >
                    <X className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <p className="mt-6 text-[13px] leading-relaxed text-muted-foreground">
          {secretary.name} é inteligência artificial e só entende o pedido: os valores das respostas
          são calculados pelo Prumo. A conversa não fica guardada.{" "}
          <Link to="/perfil" className={LINK}>
            Trocar de assistente
          </Link>
        </p>
      </main>

      <form
        className="fixed inset-x-0 bottom-0 z-30 mx-auto grid w-full max-w-[460px] grid-cols-[minmax(0,1fr)_auto] gap-2 bg-background px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <input
          aria-label={`Seu pedido ${toSecretary(secretary.code)}`}
          placeholder={`Peça ${toSecretary(secretary.code)}`}
          maxLength={MAXIMUM_TEXT}
          className="h-12 min-w-0 rounded-full border border-foreground bg-card px-5 text-base outline-hidden focus-visible:border-primary"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
        <button
          type="submit"
          aria-label="Enviar pedido"
          disabled={text.trim() === "" || ask.isPending}
          className="grid size-12 cursor-pointer place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-50"
        >
          <ArrowUp className={cn("size-5", ask.isPending ? "animate-pulse" : "")} />
        </button>
      </form>
    </>
  );
}
