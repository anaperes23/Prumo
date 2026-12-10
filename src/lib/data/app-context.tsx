// O que toda tela logada precisa: quem sou, com quem compartilho e qual visão está escolhida.
import { useSuspenseQuery } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import type { ReactElement, ReactNode } from "react";

import type { Permission, Scope } from "@/lib/core/scope";
import { ownersFor } from "@/lib/core/scope";
import type { Me, Person, Sharing } from "@/lib/data/queries";
import { meOptions, sharingOptions } from "@/lib/data/queries";
import { useScope } from "@/lib/data/scope-store";

interface App {
  readonly userId: string;
  readonly me: Me;
  readonly sharing: Sharing;
  readonly scope: Scope;
  readonly hidden: boolean;
}

const AppContext = createContext<string | null>(null);

export function AppProvider({
  userId,
  children,
}: Readonly<{ userId: string; children: ReactNode }>): ReactElement {
  return <AppContext.Provider value={userId}>{children}</AppContext.Provider>;
}

export function useApp(): App {
  const userId = useContext(AppContext);
  if (userId === null) {
    throw new Error("useApp fora do AppProvider.");
  }
  const { data: me } = useSuspenseQuery(meOptions(userId));
  const { data: sharing } = useSuspenseQuery(sharingOptions(userId));
  const chosen = useScope();
  // Sem compartilhamento ativo, a visão volta para "Eu".
  const valid =
    chosen.kind === "me" ||
    (chosen.kind === "together" && sharing.incoming.length > 0) ||
    (chosen.kind === "user" && sharing.incoming.some((grant) => grant.owner_id === chosen.userId));
  return {
    userId,
    me,
    sharing,
    scope: valid ? chosen : { kind: "me" },
    hidden: me.profile.hide_values,
  };
}

export function useOwners(permission: Permission): ReadonlyArray<string> {
  const app = useApp();
  return ownersFor(
    app.scope,
    app.userId,
    app.sharing.incoming.map((grant) => ({
      ownerId: grant.owner_id,
      permissions: grant.permissions,
    })),
    permission,
  );
}

export function personName(people: ReadonlyArray<Person>, userId: string): string {
  return people.find((person) => person.userId === userId)?.name ?? "Pessoa";
}

export function firstName(name: string | null): string {
  const first = (name ?? "").trim().split(/\s+/u)[0];
  return first === undefined || first === "" ? "você" : first;
}
