// Cliente do Supabase no celular: a sessão fica guardada no aparelho (AsyncStorage).
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import type { Database } from '../../src/integrations/supabase/types';

export const SUPABASE_URL = 'https://jrhptkynqxtjrenapaop.supabase.co';
// Chave pública (publishable): pode ficar no app, a RLS protege os dados.
const SUPABASE_KEY = 'sb_publishable_V9ZxAZb8Q_4bGwKKOpHf9Q_02HkA1Ut';
// Onde o site guarda a sessão no navegador (para abrir telas do site já logado).
export const WEB_SESSION_KEY = 'sb-jrhptkynqxtjrenapaop-auth-token';

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: AsyncStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

AppState.addEventListener('change', (estado) => {
  if (estado === 'active') {
    void supabase.auth.startAutoRefresh();
  } else {
    void supabase.auth.stopAutoRefresh();
  }
});
