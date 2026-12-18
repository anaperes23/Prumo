// Topo comum (como o AppHeader do site): avatar → Perfil, visão Eu/Nós, sininho → Atividades
// e as abas Visão geral, Cartões, Investimentos.
import { useSuspenseQuery } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { router, usePathname } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { todayInSaoPaulo } from '../../src/lib/core/dates';
import { personName, useApp } from '../../src/lib/data/app-context';
import { remindersOptions, unreadOptions } from '../../src/lib/data/queries';
import { setScope } from './scope-store';
import { site } from './tela';
import { Text } from './texto';
import { cor } from './theme';

const ABAS: ReadonlyArray<{ readonly nome: string; readonly rota: '/inicio' | '/cartoes' | '/investimentos' }> = [
  { nome: 'Visão geral', rota: '/inicio' },
  { nome: 'Cartões', rota: '/cartoes' },
  { nome: 'Investimentos', rota: '/investimentos' },
];

export function FundoDoTopo(): React.JSX.Element {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={['rgba(91,46,255,0.30)', 'rgba(91,46,255,0)']}
      style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 260 }}
    />
  );
}

function Visao(): React.JSX.Element | null {
  const { sharing, scope } = useApp();
  if (sharing.incoming.length === 0) {
    return null;
  }
  const opcoes = [
    { chave: 'me', nome: 'Eu', escolher: () => setScope({ kind: 'me' }) },
    ...sharing.incoming.map((g) => ({
      chave: `user:${g.owner_id}`,
      nome: personName(sharing.people, g.owner_id).split(' ')[0] ?? 'Pessoa',
      escolher: () => setScope({ kind: 'user', userId: g.owner_id }),
    })),
    { chave: 'together', nome: 'Nós', escolher: () => setScope({ kind: 'together' }) },
  ];
  const atual = scope.kind === 'user' ? `user:${scope.userId}` : scope.kind;
  return (
    <View style={estilos.visao}>
      {opcoes.map((o) => (
        <Pressable key={o.chave} onPress={o.escolher} style={[estilos.visaoItem, atual === o.chave ? { backgroundColor: cor.branco } : null]}>
          <Text style={{ fontSize: 13, color: atual === o.chave ? cor.tinta : cor.branco, fontWeight: atual === o.chave ? '600' : '400' }}>{o.nome}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Topo({ abas }: Readonly<{ abas: boolean }>): React.JSX.Element {
  const app = useApp();
  const caminho = usePathname();
  const { data: naoLidas } = useSuspenseQuery(unreadOptions(app.userId));
  const { data: lembretes } = useSuspenseQuery(remindersOptions(app.userId));
  const hoje = todayInSaoPaulo();
  const novidades = naoLidas + lembretes.filter((l) => l.due_date <= hoje).length;
  const inicial = (app.me.profile.display_name ?? 'P').trim().charAt(0).toUpperCase();
  return (
    <View style={{ gap: 16, paddingBottom: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => router.navigate('/perfil')} style={estilos.avatar}>
          <Text style={{ color: cor.tinta, fontSize: 16, fontWeight: '700' }}>{inicial}</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Visao />
          <Pressable onPress={() => router.push(site('/atividades'))} style={estilos.sino}>
            <Bell size={20} color={cor.branco} />
            {novidades === 0 ? null : <View style={estilos.ponto} />}
          </Pressable>
        </View>
      </View>
      {abas ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {ABAS.map((aba) => {
            const ativa = caminho === aba.rota;
            return (
              <Pressable key={aba.rota} onPress={() => router.navigate(aba.rota)} style={[estilos.aba, ativa ? estilos.abaAtiva : null]}>
                <Text style={{ fontSize: 14, color: ativa ? cor.tinta : cor.branco, fontWeight: ativa ? '600' : '400' }}>{aba.nome}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: cor.lima, alignItems: 'center', justifyContent: 'center' },
  sino: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(20,18,58,0.55)', alignItems: 'center', justifyContent: 'center' },
  ponto: { position: 'absolute', top: 10, right: 10, width: 10, height: 10, borderRadius: 5, backgroundColor: cor.lima, borderWidth: 2, borderColor: cor.tinta },
  visao: { flexDirection: 'row', gap: 4, borderRadius: 999, backgroundColor: 'rgba(20,18,58,0.55)', padding: 4 },
  visaoItem: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: 'rgba(255,255,255,0.05)' },
  aba: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  abaAtiva: { backgroundColor: cor.branco, borderColor: cor.branco },
});
