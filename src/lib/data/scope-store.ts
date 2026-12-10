// Visão escolhida (Eu, a outra pessoa ou Nós), lembrada no aparelho.
import { useSyncExternalStore } from "react";

import type { Scope } from "@/lib/core/scope";
import { parseScope, scopeKey } from "@/lib/core/scope";

const KEY = "prumo:visao";
const listeners = new Set<() => void>();

function read(): string {
  if (typeof window === "undefined") {
    return "me";
  }
  return window.localStorage.getItem(KEY) ?? "me";
}

export function setScope(scope: Scope): void {
  window.localStorage.setItem(KEY, scopeKey(scope));
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useScopeKey(): string {
  return useSyncExternalStore(subscribe, read, () => "me");
}

export function useScope(): Scope {
  return parseScope(useScopeKey());
}
