// Telas que ainda não são nativas: abrem a página do site já logada com a sessão do app.
import { router } from 'expo-router';
import { Linking, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

import { useSessao } from './sessao';
import { supabase, WEB_SESSION_KEY } from './supabase';
import { cor, SITE } from './theme';

// Hosts que abrem dentro do app (o site, login do Google, Supabase e o Pluggy Connect).
const DENTRO = [/(^|\.)sejaprumo\.com$/, /(^|\.)google\.com$/, /(^|\.)supabase\.co$/, /(^|\.)pluggy\.ai$/];

// Páginas do site que já existem nativas: o app troca para a tela nativa.
const NATIVAS: Readonly<Record<string, string>> = { '/': '/boas-vindas', '/inicio': '/inicio', '/auth': '/entrar' };

function decidir(req: ShouldStartLoadRequest, caminhoAtual: string): boolean {
  if (!req.url.startsWith('http')) {
    void Linking.openURL(req.url);
    return false;
  }
  const url = new URL(req.url);
  if (!req.isTopFrame) {
    return true;
  }
  if (url.hostname.endsWith('sejaprumo.com')) {
    const nativa = NATIVAS[url.pathname];
    if (nativa !== undefined && url.pathname !== caminhoAtual) {
      router.navigate(nativa);
      return false;
    }
    return true;
  }
  if (DENTRO.some((regra) => regra.test(url.hostname))) {
    return true;
  }
  void Linking.openURL(req.url);
  return false;
}

// O app já tem a barra de baixo nativa: esconde a do site (e a barra da Julia, que fica no Início).
const CSS = 'nav.fixed{display:none!important}a.fixed[href="/conversa"]{display:none!important}';
const ESCONDER_MENU = `(function(){var s=document.createElement('style');s.textContent=${JSON.stringify(CSS)};(document.head||document.documentElement).appendChild(s);})();`;

// O site conta ao app, quando mudam, a sessão dele e a página aberta (o site troca de página sem
// recarregar). Assim quem cria conta pelo site já fica logado no app e volta para as telas nativas.
const OBSERVAR = `(function(){var ultimo='';setInterval(function(){try{var m=JSON.stringify({sessao:localStorage.getItem(${JSON.stringify(WEB_SESSION_KEY)}),caminho:location.pathname});if(m!==ultimo){ultimo=m;window.ReactNativeWebView.postMessage(m);}}catch(e){}},1000);})();true;`;

function texto(valor: unknown): string | null {
  return typeof valor === 'string' ? valor : null;
}

async function adotarSessao(sessaoDoSite: string): Promise<void> {
  const { data } = await supabase.auth.getSession();
  if (data.session !== null) {
    return;
  }
  const lida: unknown = JSON.parse(sessaoDoSite);
  if (typeof lida !== 'object' || lida === null || !('access_token' in lida) || !('refresh_token' in lida)) {
    return;
  }
  const acesso = texto(lida.access_token);
  const renovacao = texto(lida.refresh_token);
  if (acesso !== null && renovacao !== null) {
    await supabase.auth.setSession({ access_token: acesso, refresh_token: renovacao });
  }
}

async function aoOuvir(mensagem: string, caminhoAtual: string): Promise<void> {
  const lida: unknown = JSON.parse(mensagem);
  if (typeof lida !== 'object' || lida === null || !('sessao' in lida) || !('caminho' in lida)) {
    return;
  }
  const sessaoDoSite = texto(lida.sessao);
  const caminho = texto(lida.caminho);
  if (sessaoDoSite !== null) {
    await adotarSessao(sessaoDoSite);
  } else if (caminho === '/' || caminho === '/auth') {
    // Saiu da conta pelo site (Perfil): sai no app também.
    await supabase.auth.signOut();
  }
  const nativa = caminho === null ? undefined : NATIVAS[caminho];
  if (nativa !== undefined && caminho !== caminhoAtual.split('?')[0]) {
    router.replace(nativa);
  }
}

export function TelaDoSite({ caminho }: Readonly<{ caminho: string }>): React.JSX.Element {
  const { sessao } = useSessao();
  const injetar =
    sessao === null
      ? `${ESCONDER_MENU}true;`
      : `${ESCONDER_MENU}try{localStorage.setItem(${JSON.stringify(WEB_SESSION_KEY)},${JSON.stringify(JSON.stringify(sessao))});}catch(e){}true;`;
  return (
    <WebView
      source={{ uri: `${SITE}${caminho}` }}
      style={estilos.fundo}
      originWhitelist={['*']}
      sharedCookiesEnabled
      allowsBackForwardNavigationGestures
      pullToRefreshEnabled
      setSupportMultipleWindows={false}
      injectedJavaScriptBeforeContentLoaded={injetar}
      injectedJavaScript={OBSERVAR}
      onMessage={(evento) => {
        void aoOuvir(evento.nativeEvent.data, caminho).catch(() => undefined);
      }}
      onShouldStartLoadWithRequest={(req) => decidir(req, caminho)}
      applicationNameForUserAgent="PrumoApp/1.0"
    />
  );
}

const estilos = StyleSheet.create({ fundo: { flex: 1, backgroundColor: cor.tinta } });
