import type { ReactElement } from "react";

import { personName, useApp } from "@/lib/data/app-context";
import { setScope } from "@/lib/data/scope-store";
import { cn } from "@/lib/utils";

// Eu / nome da outra pessoa / Nós. Só aparece quando alguém compartilha comigo.
export function ScopeSwitcher(): ReactElement | null {
  const { sharing, scope } = useApp();
  if (sharing.incoming.length === 0) {
    return null;
  }
  const options = [
    {
      key: "me",
      label: "Eu",
      pick: () => {
        setScope({ kind: "me" });
      },
    },
    ...sharing.incoming.map((grant) => ({
      key: `user:${grant.owner_id}`,
      label: personName(sharing.people, grant.owner_id).split(" ")[0] ?? "Pessoa",
      pick: () => {
        setScope({ kind: "user", userId: grant.owner_id });
      },
    })),
    {
      key: "together",
      label: "Nós",
      pick: () => {
        setScope({ kind: "together" });
      },
    },
  ];
  const current = scope.kind === "user" ? `user:${scope.userId}` : scope.kind;
  return (
    <div role="group" aria-label="Visão" className="flex gap-1 rounded-full bg-tinta/55 p-1">
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          aria-pressed={current === option.key}
          onClick={option.pick}
          className={cn(
            "cursor-pointer rounded-full px-3.5 py-2 text-[13px]",
            current === option.key
              ? "bg-white font-semibold text-tinta"
              : "bg-white/5 text-foreground backdrop-blur-lg",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
