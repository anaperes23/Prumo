// Telas que ainda não são nativas: abrem a página do site já logada com a sessão do app.
import { router } from 'expo-router';
import { Linking, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

import { useSessao } from './sessao';
import { WEB_SESSION_KEY } from './supabase';
import { cor, SITE } from './theme';

// Hosts que abrem dentro do app (o site, login do Google, Supabase e o Pluggy Connect).
const DENTRO = [/(^|\.)sejaprumo\.com$/, /(^|\.)google\.com$/, /(^|\.)supabase\.co$/, /(^|\.)pluggy\.ai$/];

// Páginas do site que já existem nativas: o app troca para a tela nativa.
const NATIVAS: Readonly<Record<string, string>> = { '/inicio': '/inicio', '/auth': '/entrar' };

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
      onShouldStartLoadWithRequest={(req) => decidir(req, caminho)}
      applicationNameForUserAgent="PrumoApp/1.0"
    />
  );
}

const estilos = StyleSheet.create({ fundo: { flex: 1, backgroundColor: cor.tinta } });
