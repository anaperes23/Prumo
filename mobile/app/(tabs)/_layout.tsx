// Barra de baixo: Início, Saídas, Contas e Perfil (como no site).
import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { MenuDeBaixo } from '../../src/menu';
import { useSessao } from '../../src/sessao';
import { cor } from '../../src/theme';

export default function Abas(): React.JSX.Element {
  const { carregando, sessao } = useSessao();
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
  return (
    <Tabs
      tabBar={(props) => <MenuDeBaixo {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: cor.tinta } }}
    >
      <Tabs.Screen name="inicio" options={{ title: 'Início' }} />
      <Tabs.Screen name="gastos" options={{ title: 'Saídas' }} />
      <Tabs.Screen name="contas" options={{ title: 'Contas' }} />
      <Tabs.Screen name="perfil" options={{ title: 'Perfil' }} />
      <Tabs.Screen name="cartoes" options={{ href: null }} />
      <Tabs.Screen name="investimentos" options={{ href: null }} />
    </Tabs>
  );
}
