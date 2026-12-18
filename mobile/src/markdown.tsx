// Markdown simples das respostas da Julia e do Nick: títulos (###), listas (- e 1.) e **negrito**.
import { View } from 'react-native';

import { Text } from './texto';
import { cor } from './theme';

function Linha({ texto, estilo }: Readonly<{ texto: string; estilo: { color: string; fontSize: number; lineHeight: number } }>): React.JSX.Element {
  const partes = texto.split(/(\*\*[^*]+\*\*)/u);
  return (
    <Text style={estilo}>
      {partes.map((parte, i) =>
        parte.startsWith('**') && parte.endsWith('**') && parte.length > 4 ? (
          <Text key={i} style={{ fontWeight: '700', color: cor.branco }}>
            {parte.slice(2, -2)}
          </Text>
        ) : (
          parte
        ),
      )}
    </Text>
  );
}

export function Markdown({ texto }: Readonly<{ texto: string }>): React.JSX.Element {
  const base = { color: cor.branco, fontSize: 14, lineHeight: 21 };
  const linhas = texto.replace(/\r/gu, '').split('\n');
  return (
    <View style={{ gap: 6 }}>
      {linhas.map((bruta, i) => {
        const linha = bruta.trimEnd();
        if (linha.trim() === '') {
          return <View key={i} style={{ height: 2 }} />;
        }
        const titulo = /^#{1,4}\s+(.*)$/u.exec(linha);
        if (titulo !== null) {
          return <Linha key={i} texto={`**${(titulo[1] ?? '').replace(/\*\*/gu, '')}**`} estilo={{ ...base, fontSize: 15, lineHeight: 22 }} />;
        }
        const item = /^\s*[-*•]\s+(.*)$/u.exec(linha);
        if (item !== null) {
          return (
            <View key={i} style={{ flexDirection: 'row', gap: 8, paddingLeft: 2 }}>
              <Text style={{ color: cor.lima, fontSize: 14, lineHeight: 21 }}>•</Text>
              <View style={{ flex: 1 }}>
                <Linha texto={item[1] ?? ''} estilo={base} />
              </View>
            </View>
          );
        }
        const numero = /^\s*(\d+)[.)]\s+(.*)$/u.exec(linha);
        if (numero !== null) {
          return (
            <View key={i} style={{ flexDirection: 'row', gap: 8, paddingLeft: 2 }}>
              <Text style={{ color: cor.lima, fontSize: 14, lineHeight: 21, fontWeight: '700' }}>{numero[1]}.</Text>
              <View style={{ flex: 1 }}>
                <Linha texto={numero[2] ?? ''} estilo={base} />
              </View>
            </View>
          );
        }
        return <Linha key={i} texto={linha} estilo={base} />;
      })}
    </View>
  );
}
