// Topo comum das telas do app (menos Perfil, Conta compartilhada e Atividades) e a barra do agente.
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Bell, Sparkles } from "lucide-react";
import type { ReactElement } from "react";

import { ScopeSwitcher } from "@/components/prumo/scope-switcher";
import { Initial, TopTabs } from "@/components/prumo/ui";
import { todayInSaoPaulo } from "@/lib/core/dates";
import { useApp } from "@/lib/data/app-context";
import { remindersOptions, unreadOptions } from "@/lib/data/queries";

export function agentName(agent: string | null): "Nick" | "Julia" {
  return agent === "nick" ? "Nick" : "Julia";
}

export function AppHeader(): ReactElement {
  const app = useApp();
  const { data: unread } = useSuspenseQuery(unreadOptions(app.userId));
  const { data: reminders } = useSuspenseQuery(remindersOptions(app.userId));
  const today = todayInSaoPaulo();
  const due = reminders.filter((reminder) => reminder.due_date <= today).length;
  const news = unread + due;
  return (
    <header className="topo-violeta flex flex-col gap-4 px-5 pt-5 pb-4">
      <div className="flex items-center justify-between gap-2">
        <Link to="/perfil" aria-label="Perfil">
          <Initial name={app.me.profile.display_name ?? "P"} color="bg-lima" />
        </Link>
        <div className="flex items-center gap-2">
          <ScopeSwitcher />
          <Link
            to="/atividades"
            aria-label={news === 0 ? "Atividades" : `Atividades, ${String(news)} novas`}
            className="relative grid size-11 shrink-0 place-items-center rounded-full bg-tinta/55"
          >
            <Bell className="size-5" />
            {news === 0 ? null : (
              <span className="absolute top-2.5 right-2.5 size-2.5 rounded-full border-2 border-tinta bg-lima" />
            )}
          </Link>
        </div>
      </div>
      <TopTabs />
    </header>
  );
}

// "Converse com a Julia" (ou com o Nick): fica acima do menu em todas as telas com menu.
export function AgentBar(): ReactElement {
  const app = useApp();
  const name = agentName(app.me.profile.agent);
  const who = name === "Nick" ? "o Nick" : "a Julia";
  return (
    <Link
      to="/conversa"
      aria-label={`Converse com ${who}, assistente com IA`}
      className="fixed inset-x-4 bottom-[calc(max(1rem,env(safe-area-inset-bottom))+4.75rem)] z-40 mx-auto flex h-14 max-w-[428px] items-center gap-3 rounded-full border border-lima/50 bg-linear-to-r from-violeta to-lilas pr-1.5 pl-1.5 text-white shadow-[0_10px_30px_color-mix(in_oklab,var(--violeta)_55%,transparent)]"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-tinta font-display text-base font-bold text-lima">
        {name.charAt(0)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        <span className="flex items-center gap-1.5 text-[15px] font-semibold">
          Converse com {who}
          <span className="flex items-center gap-0.5 rounded-full bg-lima px-1.5 py-0.5 text-[10px] font-bold text-tinta">
            <Sparkles className="size-3" />
            IA
          </span>
        </span>
        <span className="truncate text-xs text-claro">
          Pergunte sobre faturas, gastos e investimentos
        </span>
      </span>
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-lima text-tinta">
        <ArrowRight className="size-5" />
      </span>
    </Link>
  );
}
