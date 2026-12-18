// Moldura das telas nativas logadas: área segura, rolagem com "puxar para atualizar",
// dados do usuário (AppProvider) e, nas telas principais, as abas de cima.
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Suspense, useState } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './texto';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppProvider } from '../../src/lib/data/app-context';
import { ProtegeErro } from './erro';
import { ALTURA_MENU } from './menu';
import { FundoDoTopo, Topo } from './topo';
import { useSessao } from './sessao';
import { cor } from './theme';

export function site(caminho: string): Href {
  return { pathname: '/site', params: { caminho } };
}

export function Carregando(): React.JSX.Element {
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', paddingTop: 80 }}>
      <ActivityIndicator color={cor.lima} />
    </View>
  );
}

export function Tela({
  children,
  abas = false,
  topo = abas,
  voltar,
}: Readonly<{ children: ReactNode; abas?: boolean; topo?: boolean; voltar?: string }>): React.JSX.Element {
  const { sessao } = useSessao();
  const queryClient = useQueryClient();
  const [atualizando, setAtualizando] = useState(false);
  return (
    <SafeAreaView style={estilos.tela} edges={['top']}>
      <FundoDoTopo />
      {voltar === undefined ? null : (
        <View style={estilos.voltar}>
          <Pressable
            hitSlop={12}
            onPress={() => {
              if (router.canGoBack()) {
                router.back();
              }
            }}
          >
            <Text style={{ color: cor.lima, fontSize: 16 }}>‹ Voltar</Text>
          </Pressable>
          <Text numberOfLines={1} style={estilos.voltarTitulo}>
            {voltar}
          </Text>
        </View>
      )}
      <ScrollView
        contentContainerStyle={[estilos.conteudo, voltar === undefined ? { paddingBottom: ALTURA_MENU } : null]}
        refreshControl={
          <RefreshControl
            tintColor={cor.lima}
            refreshing={atualizando}
            onRefresh={() => {
              setAtualizando(true);
              void queryClient.invalidateQueries().finally(() => {
                setAtualizando(false);
              });
            }}
          />
        }
      >
        {sessao === null ? (
          <Carregando />
        ) : (
          <ProtegeErro>
            <AppProvider userId={sessao.user.id}>
              <Suspense fallback={<Carregando />}>
                {topo ? <Topo abas={abas} /> : null}
                <View style={{ gap: 12 }}>{children}</View>
              </Suspense>
            </AppProvider>
          </ProtegeErro>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.tinta },
  conteudo: { padding: 16, paddingBottom: 32 },
  voltar: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  voltarTitulo: { flex: 1, color: cor.branco, fontSize: 16, fontWeight: '600' },
});
