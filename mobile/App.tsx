// Prumo no iPhone: uma casca nativa que abre o site (sejaprumo.com).
import { StatusBar } from 'expo-status-bar';
import { Linking, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import type { ShouldStartLoadRequest } from 'react-native-webview/lib/WebViewTypes';

const SITE = 'https://sejaprumo.com';
const TINTA = '#14123a';

// Hosts que abrem dentro do app (o site, login do Google, Supabase e o Pluggy Connect).
const DENTRO = [/(^|\.)sejaprumo\.com$/, /(^|\.)google\.com$/, /(^|\.)supabase\.co$/, /(^|\.)pluggy\.ai$/];

function abreDentro(req: ShouldStartLoadRequest): boolean {
  if (!req.url.startsWith('http')) {
    void Linking.openURL(req.url);
    return false;
  }
  const host = new URL(req.url).hostname;
  if (DENTRO.some((regra) => regra.test(host)) || !req.isTopFrame) {
    return true;
  }
  void Linking.openURL(req.url);
  return false;
}

export default function App(): React.JSX.Element {
  return (
    <SafeAreaProvider>
      <View style={styles.fundo}>
        <StatusBar style="light" />
        <SafeAreaView style={styles.fundo} edges={['top']}>
          <WebView
            source={{ uri: SITE }}
            style={styles.fundo}
            originWhitelist={['*']}
            sharedCookiesEnabled
            allowsBackForwardNavigationGestures
            pullToRefreshEnabled
            setSupportMultipleWindows={false}
            onShouldStartLoadWithRequest={abreDentro}
            applicationNameForUserAgent="PrumoApp/1.0"
          />
        </SafeAreaView>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fundo: { flex: 1, backgroundColor: TINTA },
});
