// Ações que precisam do servidor: o app chama /api/app/<ação> do site com o token da sessão.
import { supabase } from './supabase';
import { SITE } from './theme';

export async function acao<Resultado>(nome: string, dados?: object): Promise<Resultado> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const cabecalhos: Record<string, string> = { 'content-type': 'application/json' };
  if (token !== undefined) {
    cabecalhos['authorization'] = `Bearer ${token}`;
  } else if (nome !== 'cadastro-conferir') {
    throw new Error('Sem login.');
  }
  const resposta = await fetch(`${SITE}/api/app/${nome}`, {
    method: 'POST',
    headers: cabecalhos,
    body: JSON.stringify({ data: dados ?? {} }),
  });
  if (!resposta.ok) {
    throw new Error(`Falhou (${String(resposta.status)}).`);
  }
  const corpo: { result: Resultado } = await resposta.json();
  return corpo.result;
}
