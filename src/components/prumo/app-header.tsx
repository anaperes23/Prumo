// Topo comum das telas do app: avatar, visão Eu / outra pessoa / Nós, sininho de Atividades e atalhos.
import { Link } from "@tanstack/react-router";
import { Bell } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

import { ScopeSwitcher } from "@/components/prumo/scope-switcher";
import { Initial, TopTabs } from "@/components/prumo/ui";
import { useApp } from "@/lib/data/app-context";
import { cn } from "@/lib/utils";

export function AppHeader({
  children,
  className,
}: Readonly<{ children?: ReactNode; className?: string }>): ReactElement {
  const app = useApp();
  return (
    <header className={cn("flex flex-col gap-4 px-4 pt-5", className)}>
      <div className="flex items-center justify-between gap-2">
        <Link to="/perfil" aria-label="Perfil">
          <Initial name={app.me.profile.display_name ?? "P"} color="bg-lima" />
        </Link>
        <div className="flex items-center gap-2">
          <ScopeSwitcher />
          <Link
            to="/atividades"
            aria-label="Atividades"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-tinta/55"
          >
            <Bell className="size-5" />
          </Link>
        </div>
      </div>
      <TopTabs />
      {children}
    </header>
  );
}
