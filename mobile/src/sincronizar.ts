// Ao abrir o app (e ao voltar para ele), pede ao Open Finance os dados mais recentes de cada
// banco, no máximo a cada 5 minutos, e atualiza as telas quando terminar, sem travar nada.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { acao } from './api';

const A_CADA_MS = 5 * 60 * 1000;
let ultima = 0;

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
      void acao<{ synced: number }>('banco-sincronizar')
        .then((r) => (r.synced > 0 ? queryClient.invalidateQueries() : undefined))
        .catch(() => {
          ultima = 0;
        });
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
