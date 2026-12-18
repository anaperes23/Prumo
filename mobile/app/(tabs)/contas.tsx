// Ainda não é nativa: mostra a tela do site já logada.
import { SafeAreaView } from 'react-native-safe-area-context';

import { TelaDoSite } from '../../src/tela-do-site';
import { cor } from '../../src/theme';

export default function Aba(): React.JSX.Element {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: cor.tinta }} edges={['top']}>
      <TelaDoSite caminho="/contas" />
    </SafeAreaView>
  );
}
