import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { useSessao } from '../src/sessao';
import { cor } from '../src/theme';

export default function Entrada(): React.JSX.Element {
  const { carregando, sessao } = useSessao();
  if (carregando) {
    return (
      <View style={{ flex: 1, backgroundColor: cor.tinta, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={cor.lima} />
      </View>
    );
  }
  return <Redirect href={sessao === null ? '/boas-vindas' : '/inicio'} />;
}
