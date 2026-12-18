// Visão escolhida (Eu, a outra pessoa ou Nós), lembrada no aparelho.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import type { Scope } from '../../src/lib/core/scope';
import { parseScope, scopeKey } from '../../src/lib/core/scope';

const KEY = 'prumo:visao';
const listeners = new Set<() => void>();
let atual = 'me';

function avisar(): void {
  for (const listener of listeners) {
    listener();
  }
}

void AsyncStorage.getItem(KEY).then((salvo) => {
  if (salvo !== null) {
    atual = salvo;
    avisar();
  }
});

export function setScope(scope: Scope): void {
  atual = scopeKey(scope);
  void AsyncStorage.setItem(KEY, atual);
  avisar();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useScopeKey(): string {
  return useSyncExternalStore(subscribe, () => atual, () => 'me');
}

export function useScope(): Scope {
  return parseScope(useScopeKey());
}
