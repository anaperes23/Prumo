// Moldura das telas nativas logadas: área segura, rolagem com "puxar para atualizar",
// dados do usuário (AppProvider) e, nas telas principais, as abas de cima.
import { useQueryClient } from '@tanstack/react-query';
import { router, usePathname } from 'expo-router';
import type { Href } from 'expo-router';
import { Suspense, useState } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppProvider } from '../../src/lib/data/app-context';
import { ProtegeErro } from './erro';
import { useSessao } from './sessao';
import { cor } from './theme';

export function site(caminho: string): Href {
  return { pathname: '/site', params: { caminho } };
}

const ABAS: ReadonlyArray<{ readonly nome: string; readonly rota: '/inicio' | '/cartoes' | '/investimentos' }> = [
  { nome: 'Visão geral', rota: '/inicio' },
  { nome: 'Cartões', rota: '/cartoes' },
  { nome: 'Investimentos', rota: '/investimentos' },
];

function AbasDeCima(): React.JSX.Element {
  const caminho = usePathname();
  return (
    <View style={estilos.abas}>
      {ABAS.map((aba) => {
        const ativa = caminho === aba.rota;
        return (
          <Pressable
            key={aba.rota}
            onPress={() => {
              router.navigate(aba.rota);
            }}
            style={[estilos.aba, ativa ? estilos.abaAtiva : null]}
          >
            <Text style={[estilos.abaTexto, ativa ? { color: cor.tinta, fontWeight: '700' } : null]}>{aba.nome}</Text>
          </Pressable>
        );
      })}
    </View>
  );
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
  voltar,
}: Readonly<{ children: ReactNode; abas?: boolean; voltar?: string }>): React.JSX.Element {
  const { sessao } = useSessao();
  const queryClient = useQueryClient();
  const [atualizando, setAtualizando] = useState(false);
  return (
    <SafeAreaView style={estilos.tela} edges={['top']}>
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
        contentContainerStyle={estilos.conteudo}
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
        {abas ? <AbasDeCima /> : null}
        {sessao === null ? (
          <Carregando />
        ) : (
          <ProtegeErro>
            <AppProvider userId={sessao.user.id}>
              <Suspense fallback={<Carregando />}>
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
  abas: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  aba: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: cor.vidroBorda,
    justifyContent: 'center',
  },
  abaAtiva: { backgroundColor: cor.lima, borderColor: cor.lima },
  abaTexto: { color: cor.claro, fontSize: 13 },
  voltar: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  voltarTitulo: { flex: 1, color: cor.branco, fontSize: 16, fontWeight: '600' },
});
