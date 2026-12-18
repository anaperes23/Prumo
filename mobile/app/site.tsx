// Página do site dentro do app (telas que ainda não são nativas), com botão de voltar.
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Text } from '../src/texto';
import { SafeAreaView } from 'react-native-safe-area-context';

import { TelaDoSite } from '../src/tela-do-site';
import { cor } from '../src/theme';

export default function Site(): React.JSX.Element {
  const { caminho } = useLocalSearchParams<{ caminho?: string }>();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: cor.tinta }} edges={['top']}>
      <View style={{ height: 44, justifyContent: 'center', paddingHorizontal: 12 }}>
        <Pressable
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/inicio');
            }
          }}
          hitSlop={12}
        >
          <Text style={{ color: cor.lima, fontSize: 16 }}>‹ Voltar</Text>
        </Pressable>
      </View>
      <TelaDoSite caminho={typeof caminho === 'string' && caminho.startsWith('/') ? caminho : '/inicio'} />
    </SafeAreaView>
  );
}
