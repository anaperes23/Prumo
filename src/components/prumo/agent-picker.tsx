// Escolha entre Julia e Nick: o escolhido cresce, ganha o aro lima e um selo de check; o outro apaga.
import { Check } from "lucide-react";
import type { ReactElement } from "react";

import { AgentAvatar } from "@/components/prumo/agent-avatar";
import { cn } from "@/lib/utils";

export type AgentId = "julia" | "nick";

const OPTIONS = [
  {
    id: "julia",
    name: "Julia",
    text: "Explica com calma e sugere próximos passos.",
  },
  { id: "nick", name: "Nick", text: "Direto ao ponto, números primeiro." },
] as const;

export function AgentPicker({
  value,
  onChange,
  compact = false,
}: Readonly<{
  value: AgentId;
  onChange: (agent: AgentId) => void;
  compact?: boolean;
}>): ReactElement {
  return (
    <div role="radiogroup" aria-label="Agente" className="grid grid-cols-2 gap-3">
      {OPTIONS.map((item) => {
        const chosen = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={chosen}
            onClick={() => {
              onChange(item.id);
            }}
            className={cn(
              "glass relative flex cursor-pointer flex-col items-center gap-2 rounded-card border-2 text-center transition-all duration-300 ease-out",
              compact ? "p-3" : "p-4",
              chosen
                ? "scale-[1.03] border-lima bg-lima/10 shadow-[0_0_0_4px_color-mix(in_oklab,var(--lima)_18%,transparent)]"
                : "scale-95 border-transparent opacity-60 saturate-50",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "absolute top-2 right-2 grid size-6 place-items-center rounded-full bg-lima text-tinta transition-all duration-300",
                chosen ? "scale-100 opacity-100" : "scale-0 opacity-0",
              )}
            >
              <Check className="size-4" />
            </span>
            <AgentAvatar
              name={item.name}
              className={cn(
                "transition-all duration-300",
                compact ? "size-14 text-xl" : "size-20 text-2xl",
                chosen ? "ring-[3px] ring-lima" : "ring-0",
              )}
            />
            <span className="font-semibold">{item.name}</span>
            <span className="text-xs text-suave">{item.text}</span>
          </button>
        );
      })}
    </div>
  );
}
