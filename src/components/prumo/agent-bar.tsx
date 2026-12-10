// Barra "Converse com a Julia / com o Nick" acima do menu; leva ao chat com o agente escolhido.
import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import type { ReactElement } from "react";

import { Initial } from "@/components/prumo/ui";
import { useApp } from "@/lib/data/app-context";

export function agentLabel(agent: string | null): { readonly name: string; readonly talk: string } {
  return agent === "nick"
    ? { name: "Nick", talk: "Converse com o Nick" }
    : { name: "Julia", talk: "Converse com a Julia" };
}

export function AgentBar(): ReactElement {
  const app = useApp();
  const agent = agentLabel(app.me.profile.agent);
  return (
    <Link
      to="/chat"
      aria-label={agent.talk}
      className="fixed inset-x-4 bottom-[calc(max(1rem,env(safe-area-inset-bottom))+4.75rem)] z-40 mx-auto flex h-13 max-w-[428px] items-center gap-2.5 rounded-full border border-vidro-borda bg-tinta/90 py-1.5 pr-1.5 pl-2 text-sm text-suave shadow-soft backdrop-blur-xl"
    >
      <Initial
        name={agent.name}
        color={agent.name === "Nick" ? "bg-coral" : "bg-lilas"}
        size="sm"
      />
      <span className="flex-1">{agent.talk}</span>
      <span className="grid size-10 place-items-center rounded-full bg-lima text-tinta">
        <ArrowRight className="size-4" />
      </span>
    </Link>
  );
}
