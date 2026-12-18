// Barra da Julia (ou do Nick) colada acima do menu de baixo, e o menu flutuante de vidro,
// como no site.
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { ArrowRight, ChartColumn, ChartLine, CreditCard, House, Sparkles, UserRound } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { Suspense, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppProvider, useApp } from '../../src/lib/data/app-context';
import { AGENT_IMAGES } from '../../src/lib/images';
import { ProtegeErro } from './erro';
import { useSessao } from './sessao';
import { site } from './tela';
import { Text } from './texto';
import { cor, SITE } from './theme';

// Espaço que as telas deixam embaixo para o menu e a barra da Julia.
export const ALTURA_MENU = 170;

const ITENS: ReadonlyArray<{ readonly nome: string; readonly icone: LucideIcon; readonly tambem: ReadonlyArray<string> }> = [
  { nome: 'inicio', icone: House, tambem: [] },
  { nome: 'gastos', icone: ChartColumn, tambem: [] },
  { nome: 'cartoes', icone: CreditCard, tambem: [] },
  { nome: 'investimentos', icone: ChartLine, tambem: [] },
  { nome: 'perfil', icone: UserRound, tambem: [] },
];

function Avatar({ nome }: Readonly<{ nome: 'Julia' | 'Nick' }>): React.JSX.Element {
  const [falhou, setFalhou] = useState(false);
  return (
    <LinearGradient colors={[cor.violeta, cor.lilas]} style={estilos.avatar}>
      {falhou ? (
        <Text style={{ color: cor.branco, fontWeight: '700', fontFamily: 'display', fontSize: 16 }}>{nome.charAt(0)}</Text>
      ) : (
        <Image
          source={{ uri: `${SITE}${nome === 'Nick' ? AGENT_IMAGES.nick : AGENT_IMAGES.julia}` }}
          style={{ width: 44, height: 44 }}
          resizeMode="cover"
          onError={() => {
            setFalhou(true);
          }}
        />
      )}
    </LinearGradient>
  );
}

function BarraDoAgente(): React.JSX.Element {
  const app = useApp();
  const nome = app.me.profile.agent === 'nick' ? 'Nick' : 'Julia';
  const quem = nome === 'Nick' ? 'o Nick' : 'a Julia';
  return (
    <Pressable onPress={() => router.push(site('/conversa'))} style={estilos.sombraAgente}>
      <LinearGradient colors={[cor.violeta, cor.lilas]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={estilos.agente}>
        <Avatar nome={nome} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={{ color: cor.branco, fontSize: 15, fontWeight: '600' }}>Converse com {quem}</Text>
            <View style={estilos.ia}>
              <Sparkles size={11} color={cor.tinta} />
              <Text style={{ color: cor.tinta, fontSize: 10, fontWeight: '700' }}>IA</Text>
            </View>
          </View>
          <Text numberOfLines={1} style={{ color: cor.claro, fontSize: 12 }}>
            Pergunte sobre faturas, gastos e investimentos
          </Text>
        </View>
        <View style={estilos.seta}>
          <ArrowRight size={20} color={cor.tinta} />
        </View>
      </LinearGradient>
    </Pressable>
  );
}

export function MenuDeBaixo({ state, navigateToTab }: Readonly<BottomTabBarProps>): React.JSX.Element {
  const { sessao } = useSessao();
  const margem = useSafeAreaInsets();
  const atual = state.routes[state.index]?.name ?? '';
  const chave = (nome: string): string | undefined => state.routes.find((r) => r.name === nome)?.key;
  return (
    <View pointerEvents="box-none" style={[estilos.base, { bottom: Math.max(16, margem.bottom) }]}>
      {sessao === null ? null : (
        <ProtegeErro>
          <AppProvider userId={sessao.user.id}>
            <Suspense fallback={null}>
              <BarraDoAgente />
            </Suspense>
          </AppProvider>
        </ProtegeErro>
      )}
      <View style={estilos.menu}>
        <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
        {ITENS.map((item) => {
          const ativo = atual === item.nome || item.tambem.includes(atual);
          const Icone = item.icone;
          return (
            <Pressable
              key={item.nome}
              onPress={() => {
                const k = chave(item.nome);
                if (k !== undefined) {
                  navigateToTab(k);
                }
              }}
              style={[estilos.item, ativo ? { backgroundColor: cor.lima } : null]}
            >
              <Icone size={20} color={ativo ? cor.tinta : cor.branco} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  base: { position: 'absolute', left: 16, right: 16, gap: 12 },
  sombraAgente: {
    borderRadius: 999,
    shadowColor: cor.violeta,
    shadowOpacity: 0.55,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 10 },
  },
  agente: {
    height: 56,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(200,245,60,0.5)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 6,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: cor.lima,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ia: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: cor.lima, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 2 },
  seta: { width: 44, height: 44, borderRadius: 22, backgroundColor: cor.lima, alignItems: 'center', justifyContent: 'center' },
  menu: {
    height: 64,
    borderRadius: 32,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: cor.vidro,
    borderWidth: 1,
    borderColor: cor.vidroBorda,
  },
  item: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});
