// Política de privacidade e termos de uso (mesmos textos do site).
import { useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LEGAL_VERSION, PRIVACY_SECTIONS, TERMS_SECTIONS } from '../../src/lib/legal';
import { BarraVoltar } from '../src/tela';
import { Text } from '../src/texto';
import { cor } from '../src/theme';

export default function Documento(): React.JSX.Element {
  const { qual } = useLocalSearchParams<{ qual?: string }>();
  const termos = qual === 'termos';
  const secoes = termos ? TERMS_SECTIONS : PRIVACY_SECTIONS;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: cor.tinta }} edges={['top']}>
      <BarraVoltar titulo="" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}>
        <Text style={{ color: cor.branco, fontSize: 28, lineHeight: 34, fontWeight: '600', fontFamily: 'display' }}>
          {termos ? 'Termos de uso' : 'Política de privacidade'}
        </Text>
        <Text style={{ color: cor.suave, fontSize: 14, marginTop: 4 }}>{LEGAL_VERSION}</Text>
        {secoes.map(([titulo, texto]) => (
          <View key={titulo} style={{ marginTop: 24, gap: 6 }}>
            <Text style={{ color: cor.branco, fontSize: 18, fontWeight: '600' }}>{titulo}</Text>
            <Text style={{ color: cor.claro, fontSize: 15, lineHeight: 23 }}>{texto}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
