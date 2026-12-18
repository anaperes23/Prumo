// Peças visuais do app nativo: cartão de vidro, rótulo, valor, logo do banco e o círculo das saídas.
import { useState } from 'react';
import type { ReactNode } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './texto';
import type { StyleProp, TextStyle, ViewStyle } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import type { BankBrand } from '../../src/lib/core/banks';
import { formatCents } from '../../src/lib/core/money';
import { bankLogo } from '../../src/lib/images';
import { cor, raio, SITE } from './theme';

export function Vidro({
  children,
  style,
  onPress,
}: Readonly<{ children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }>): React.JSX.Element {
  if (onPress === undefined) {
    return <View style={[estilos.vidro, style]}>{children}</View>;
  }
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [estilos.vidro, style, pressed ? { opacity: 0.7 } : null]}>
      {children}
    </Pressable>
  );
}

export function Rotulo({ children, style }: Readonly<{ children: ReactNode; style?: StyleProp<TextStyle> }>): React.JSX.Element {
  return <Text style={[estilos.rotulo, style]}>{children}</Text>;
}

export function Dinheiro({
  cents,
  escondido,
  style,
}: Readonly<{ cents: number; escondido: boolean; style?: StyleProp<TextStyle> }>): React.JSX.Element {
  return <Text style={[estilos.dinheiro, style]}>{escondido ? 'R$ •••' : formatCents(cents)}</Text>;
}

const TAMANHO = { xs: 20, sm: 28, md: 40 } as const;

export function LogoBanco({
  bank,
  name,
  size = 'md',
  ring = false,
}: Readonly<{ bank: BankBrand | null; name: string; size?: keyof typeof TAMANHO; ring?: boolean }>): React.JSX.Element {
  const [falhou, setFalhou] = useState<string | null>(null);
  const caminho = bank === null ? null : bankLogo(bank.id);
  const logo = caminho === null || caminho === falhou ? null : caminho;
  const lado = TAMANHO[size];
  const sigla = bank === null ? name.trim().slice(0, 2).toUpperCase() : bank.short;
  const fundo = logo !== null ? cor.branco : bank === null ? cor.lilas : bank.color;
  const tinta = bank === null ? cor.tinta : bank.ink;
  return (
    <View
      style={{
        width: lado,
        height: lado,
        borderRadius: lado / 2,
        backgroundColor: fundo,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        borderWidth: ring ? 2 : 0,
        borderColor: 'rgba(20,18,58,0.6)',
      }}
    >
      {logo === null ? (
        <Text style={{ color: tinta, fontWeight: '700', fontSize: lado * 0.38 }}>{sigla}</Text>
      ) : (
        <Image
          source={{ uri: `${SITE}${logo}` }}
          style={{ width: lado, height: lado }}
          resizeMode="cover"
          onError={() => {
            setFalhou(caminho);
          }}
        />
      )}
    </View>
  );
}

export interface Fatia {
  readonly key: string;
  readonly cents: number;
  readonly color: string;
}

export function Rosca({
  partes,
  tamanho,
  children,
}: Readonly<{ partes: ReadonlyArray<Fatia>; tamanho: number; children?: ReactNode }>): React.JSX.Element {
  const total = partes.reduce((soma, parte) => soma + Math.max(0, parte.cents), 0);
  const espessura = tamanho * 0.15;
  const r = (tamanho - espessura) / 2;
  const volta = 2 * Math.PI * r;
  const folga = partes.length > 1 ? volta * 0.006 : 0;
  let inicio = 0;
  return (
    <View style={{ width: tamanho, height: tamanho }}>
      <Svg width={tamanho} height={tamanho} style={{ transform: [{ rotate: '-90deg' }] }}>
        {total === 0 ? (
          <Circle cx={tamanho / 2} cy={tamanho / 2} r={r} stroke={cor.vazio} strokeWidth={espessura} fill="none" />
        ) : (
          partes.map((parte) => {
            const comprimento = (Math.max(0, parte.cents) / total) * volta;
            const traco = Math.max(0, comprimento - folga);
            const deslocamento = -inicio;
            inicio += comprimento;
            return (
              <Circle
                key={parte.key}
                cx={tamanho / 2}
                cy={tamanho / 2}
                r={r}
                stroke={parte.color}
                strokeWidth={espessura}
                fill="none"
                strokeDasharray={`${String(traco)} ${String(volta)}`}
                strokeDashoffset={deslocamento}
              />
            );
          })
        )}
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>{children}</View>
    </View>
  );
}

export function Botao({
  titulo,
  onPress,
  desativado = false,
}: Readonly<{ titulo: string; onPress: () => void; desativado?: boolean }>): React.JSX.Element {
  return (
    <Pressable
      onPress={onPress}
      disabled={desativado}
      style={({ pressed }) => [estilos.botao, desativado || pressed ? { opacity: 0.6 } : null]}
    >
      <Text style={estilos.botaoTexto}>{titulo}</Text>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  vidro: {
    backgroundColor: cor.vidro,
    borderColor: cor.vidroBorda,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: raio.card,
    padding: 14,
    gap: 8,
  },
  rotulo: { color: cor.suave, fontSize: 12 },
  dinheiro: { color: cor.branco, fontVariant: ['tabular-nums'], fontFamily: 'display', fontWeight: '500' },
  botao: {
    height: 52,
    borderRadius: 999,
    backgroundColor: cor.lima,
    alignItems: 'center',
    justifyContent: 'center',
  },
  botaoTexto: { color: cor.tinta, fontSize: 16, fontWeight: '700' },
});

// Linha com bolinha de cor, nome e valor (legendas e listas).
export function Linha({
  cor: bolinha,
  nome,
  valor,
  grande = false,
}: Readonly<{ cor: string; nome: string; valor: ReactNode; grande?: boolean }>): React.JSX.Element {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: grande ? 10 : 8, height: grande ? 10 : 8, borderRadius: 5, backgroundColor: bolinha }} />
      <Text numberOfLines={1} style={{ flex: 1, color: cor.claro, fontSize: grande ? 14 : 12 }}>
        {nome}
      </Text>
      <Text style={{ color: cor.branco, fontSize: grande ? 14 : 12, fontWeight: '600' }}>{valor}</Text>
    </View>
  );
}

export function Titulo({ children }: Readonly<{ children: ReactNode }>): React.JSX.Element {
  return <Text style={{ color: cor.branco, fontSize: 26, fontWeight: '600', fontFamily: 'display', paddingHorizontal: 4 }}>{children}</Text>;
}

export function Nota({ children }: Readonly<{ children: ReactNode }>): React.JSX.Element {
  return <Text style={{ color: cor.suave, fontSize: 12, lineHeight: 17 }}>{children}</Text>;
}

export function Vazio({ titulo, texto }: Readonly<{ titulo: string; texto: string }>): React.JSX.Element {
  return (
    <Vidro>
      <Text style={{ color: cor.branco, fontSize: 16, fontWeight: '600' }}>{titulo}</Text>
      <Text style={{ color: cor.suave, fontSize: 13 }}>{texto}</Text>
    </Vidro>
  );
}

// Cores das categorias, na ordem do maior para o menor (mesmas do site).
const FATIAS = [cor.ouro, cor.lilas, cor.coral, cor.azul, cor.menta, cor.rosa, cor.cat5, cor.lavanda];

export function corDaFatia(indice: number): string {
  return FATIAS[indice % FATIAS.length] ?? cor.lavanda;
}

export const separador = { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.1)' } as const;

// Símbolo do Prumo (cópia do prumo-simbolo.svg do guia da marca).
export function Logo({ tamanho = 36 }: Readonly<{ tamanho?: number }>): React.JSX.Element {
  return (
    <Svg width={tamanho} height={tamanho} viewBox="0 0 120 120">
      <Rect width={120} height={120} rx={28} fill="#5B2EFF" />
      <Path d="M34 26H86M60 26V62" stroke="#FFFFFF" strokeWidth={8} strokeLinecap="round" fill="none" />
      <Path d="M60 54L80 74L60 102L40 74Z" fill="#C8F53C" stroke="#C8F53C" strokeWidth={6} strokeLinejoin="round" />
    </Svg>
  );
}

// Caixinha de marcar (checkbox) com rótulo.
export function Marcar({ marcado, rotulo, onPress }: Readonly<{ marcado: boolean; rotulo: string; onPress: () => void }>): React.JSX.Element {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 }}>
      <View
        style={{
          width: 18,
          height: 18,
          borderRadius: 5,
          borderWidth: 1,
          borderColor: marcado ? cor.lima : cor.suave,
          backgroundColor: marcado ? cor.lima : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {marcado ? <Text style={{ color: cor.tinta, fontSize: 12, fontWeight: '700' }}>✓</Text> : null}
      </View>
      <Text style={{ color: cor.branco, fontSize: 14 }}>{rotulo}</Text>
    </Pressable>
  );
}

// Botão secundário (vidro) e de perigo (coral).
export function BotaoVidro({
  titulo,
  onPress,
  desativado = false,
  perigo = false,
}: Readonly<{ titulo: string; onPress: () => void; desativado?: boolean; perigo?: boolean }>): React.JSX.Element {
  return (
    <Pressable
      onPress={onPress}
      disabled={desativado}
      style={({ pressed }) => [
        {
          flex: 1,
          height: 48,
          borderRadius: 999,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: perigo ? cor.coral : cor.vidro,
          borderWidth: perigo ? 0 : 1,
          borderColor: cor.vidroBorda,
        },
        desativado || pressed ? { opacity: 0.6 } : null,
      ]}
    >
      <Text style={{ color: perigo ? cor.tinta : cor.branco, fontSize: 15, fontWeight: '700' }}>{titulo}</Text>
    </Pressable>
  );
}
