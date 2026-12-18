// Sessão do Supabase no app: quem está logado, avisando as telas quando muda.
import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import { supabase } from './supabase';

interface EstadoSessao {
  readonly carregando: boolean;
  readonly sessao: Session | null;
}

const Contexto = createContext<EstadoSessao>({ carregando: true, sessao: null });

export function ProvedorSessao({ children }: Readonly<{ children: ReactNode }>): React.JSX.Element {
  const [estado, setEstado] = useState<EstadoSessao>({ carregando: true, sessao: null });
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setEstado({ carregando: false, sessao: data.session });
    });
    const { data } = supabase.auth.onAuthStateChange((_evento, sessao) => {
      setEstado({ carregando: false, sessao });
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }, []);
  return <Contexto.Provider value={estado}>{children}</Contexto.Provider>;
}

export function useSessao(): EstadoSessao {
  return useContext(Contexto);
}
