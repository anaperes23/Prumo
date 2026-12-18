// Ao abrir o app (e ao voltar para ele), pede ao Open Finance os dados mais recentes de cada
// banco, no máximo a cada 5 minutos, e atualiza as telas quando terminar, sem travar nada.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { acao } from './api';

const A_CADA_MS = 5 * 60 * 1000;
let ultima = 0;

// Se há uma atualização em andamento (o topo do Início mostra "Atualizando…").
let rodando = false;
const ouvintes = new Set<() => void>();
function marcar(valor: boolean): void {
  rodando = valor;
  ouvintes.forEach((ouvir) => ouvir());
}

export function useSincronizando(): boolean {
  return useSyncExternalStore(
    (ouvir) => {
      ouvintes.add(ouvir);
      return () => ouvintes.delete(ouvir);
    },
    () => rodando,
  );
}

export function useSincronizarAoEntrar(userId: string | null): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (userId === null) {
      return;
    }
    function sincronizar(): void {
      if (Date.now() - ultima < A_CADA_MS) {
        return;
      }
      ultima = Date.now();
      marcar(true);
      // Atualiza as telas mesmo sem dado novo: a hora de "Atualizado" no topo muda.
      void acao<{ synced: number }>('banco-sincronizar', { compartilhadas: true })
        .then(() => queryClient.invalidateQueries())
        .catch(() => {
          ultima = 0;
        })
        .finally(() => marcar(false));
    }
    sincronizar();
    const assinatura = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') {
        sincronizar();
      }
    });
    return () => assinatura.remove();
  }, [userId, queryClient]);
}
