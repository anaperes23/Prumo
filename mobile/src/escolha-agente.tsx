// Escolha entre Julia e Nick com as fotos (como no site): o escolhido cresce, ganha o aro lima e
// um selo de check; o outro apaga.
import { Check } from 'lucide-react-native';
import { Image, Pressable, View } from 'react-native';

import { AGENT_IMAGES } from '../../src/lib/images';
import { Text } from './texto';
import { cor, raio, SITE } from './theme';

export type Agente = 'julia' | 'nick';

const OPCOES = [
  { id: 'julia', nome: 'Julia', texto: 'Explica com calma e sugere próximos passos.' },
  { id: 'nick', nome: 'Nick', texto: 'Direto ao ponto, números primeiro.' },
] as const;

export function EscolhaAgente({
  valor,
  mudar,
  compacto = false,
}: Readonly<{ valor: Agente; mudar: (agente: Agente) => void; compacto?: boolean }>): React.JSX.Element {
  const foto = compacto ? 56 : 80;
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      {OPCOES.map((a) => {
        const escolhido = valor === a.id;
        return (
          <Pressable
            key={a.id}
            onPress={() => mudar(a.id)}
            style={{
              flex: 1,
              alignItems: 'center',
              gap: 8,
              padding: compacto ? 12 : 16,
              borderRadius: raio.card,
              borderWidth: 2,
              borderColor: escolhido ? cor.lima : 'transparent',
              backgroundColor: escolhido ? 'rgba(200,245,60,0.1)' : cor.vidro,
              opacity: escolhido ? 1 : 0.6,
              transform: [{ scale: escolhido ? 1.03 : 0.95 }],
            }}
          >
            {escolhido ? (
              <View style={{ position: 'absolute', top: 8, right: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: cor.lima, alignItems: 'center', justifyContent: 'center' }}>
                <Check size={16} color={cor.tinta} />
              </View>
            ) : null}
            <Image
              source={{ uri: `${SITE}${a.id === 'nick' ? AGENT_IMAGES.nick : AGENT_IMAGES.julia}` }}
              style={{ width: foto, height: foto, borderRadius: foto / 2, borderWidth: escolhido ? 3 : 0, borderColor: cor.lima, backgroundColor: cor.violeta }}
            />
            <Text style={{ color: cor.branco, fontWeight: '600' }}>{a.nome}</Text>
            <Text style={{ color: cor.suave, fontSize: 12, textAlign: 'center' }}>{a.texto}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
