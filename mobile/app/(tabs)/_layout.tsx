// Barra de baixo: Início, Saídas, Contas e Perfil (como no site).
import { useQuery } from '@tanstack/react-query';
import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { meOptions } from '../../../src/lib/data/queries';
import { MenuDeBaixo } from '../../src/menu';
import { useSincronizarAoEntrar } from '../../src/sincronizar';
import { useSessao } from '../../src/sessao';
import { cor } from '../../src/theme';

export default function Abas(): React.JSX.Element {
  const { carregando, sessao } = useSessao();
  const eu = useQuery({ ...meOptions(sessao?.user.id ?? ''), enabled: sessao !== null });
  useSincronizarAoEntrar(sessao?.user.id ?? null);
  if (carregando) {
    return (
      <View style={{ flex: 1, backgroundColor: cor.tinta, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={cor.lima} />
      </View>
    );
  }
  if (sessao === null) {
    return <Redirect href="/boas-vindas" />;
  }
  // Cadastro pela metade: continua do passo que falta.
  if (eu.data !== undefined && eu.data.profile.onboarding_completed_at === null) {
    return <Redirect href="/cadastro" />;
  }
  return (
    <Tabs
      tabBar={(props) => <MenuDeBaixo {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: cor.tinta } }}
    >
      <Tabs.Screen name="inicio" options={{ title: 'Início' }} />
      <Tabs.Screen name="gastos" options={{ title: 'Saídas' }} />
      <Tabs.Screen name="cartoes" options={{ title: 'Cartões' }} />
      <Tabs.Screen name="investimentos" options={{ title: 'Investimentos' }} />
      <Tabs.Screen name="perfil" options={{ title: 'Perfil' }} />
    </Tabs>
  );
}
