// Cartão de crédito com cara de plástico de verdade: proporção do cartão, degradê na cor do
// banco, brilho, chip, aproximação, número, nome, nível e a bandeira.
import { LinearGradient } from 'expo-linear-gradient';
import { Nfc } from 'lucide-react-native';
import { View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient as SvgGradient, Rect, Stop } from 'react-native-svg';

import type { BankBrand } from '../../src/lib/core/banks';
import { Text } from './texto';
import { cor } from './theme';
import { LogoBanco } from './ui';

// Mistura a cor com preto (fator < 0) ou branco (fator > 0).
function tom(hex: string, fator: number): string {
  const limpo = hex.replace('#', '');
  if (!/^[0-9a-f]{6}$/iu.test(limpo)) {
    return hex;
  }
  const canal = (i: number): string => {
    const v = parseInt(limpo.slice(i, i + 2), 16);
    const alvo = fator < 0 ? 0 : 255;
    const novo = Math.round(v + (alvo - v) * Math.abs(fator));
    return novo.toString(16).padStart(2, '0');
  };
  return `#${canal(0)}${canal(2)}${canal(4)}`;
}

function Chip(): React.JSX.Element {
  return (
    <Svg width={38} height={28} viewBox="0 0 46 34">
      <Defs>
        <SvgGradient id="ouro" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#f4dc8b" />
          <Stop offset="0.5" stopColor="#d4ae52" />
          <Stop offset="1" stopColor="#b8913a" />
        </SvgGradient>
      </Defs>
      <Rect x={0.5} y={0.5} width={45} height={33} rx={6} fill="url(#ouro)" stroke="#9c7a2c" strokeWidth={0.8} />
      <Line x1={0} y1={11} x2={15} y2={11} stroke="#9c7a2c" strokeWidth={0.8} />
      <Line x1={0} y1={23} x2={15} y2={23} stroke="#9c7a2c" strokeWidth={0.8} />
      <Line x1={31} y1={11} x2={46} y2={11} stroke="#9c7a2c" strokeWidth={0.8} />
      <Line x1={31} y1={23} x2={46} y2={23} stroke="#9c7a2c" strokeWidth={0.8} />
      <Rect x={15} y={6} width={16} height={22} rx={3} fill="none" stroke="#9c7a2c" strokeWidth={0.8} />
    </Svg>
  );
}

function Bandeira({ marca, tinta }: Readonly<{ marca: string | null; tinta: string }>): React.JSX.Element | null {
  const nome = (marca ?? '').toUpperCase();
  if (nome.includes('MASTER')) {
    return (
      <Svg width={44} height={27} viewBox="0 0 52 32">
        <Circle cx={18} cy={16} r={15} fill="#eb001b" />
        <Circle cx={34} cy={16} r={15} fill="#f79e1b" fillOpacity={0.9} />
      </Svg>
    );
  }
  if (nome.includes('VISA')) {
    return <Text style={{ color: tinta, fontSize: 22, fontWeight: '700', fontStyle: 'italic', letterSpacing: 1 }}>VISA</Text>;
  }
  if (nome.includes('ELO')) {
    return <Text style={{ color: tinta, fontSize: 24, fontWeight: '700' }}>elo</Text>;
  }
  if (nome.includes('AMEX') || nome.includes('AMERICAN')) {
    return <Text style={{ color: tinta, fontSize: 16, fontWeight: '700' }}>AMEX</Text>;
  }
  return nome === '' || nome === 'OTHER' ? null : <Text style={{ color: tinta, fontSize: 16, fontWeight: '700' }}>{nome}</Text>;
}

export function Plastico({
  banco,
  nomeDoBanco,
  final,
  titular,
  nivel,
  marca,
  rodape,
}: Readonly<{
  banco: BankBrand | null;
  nomeDoBanco: string;
  final: string | null;
  titular: string | null;
  nivel: string | null;
  marca: string | null;
  rodape?: string;
}>): React.JSX.Element {
  const base = banco?.color ?? cor.violeta;
  const tinta = banco?.ink ?? cor.branco;
  return (
    <View style={{ width: '86%', alignSelf: 'center', borderRadius: 18, shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 16, shadowOffset: { width: 0, height: 10 } }}>
      <LinearGradient
        colors={[tom(base, 0.18), base, tom(base, -0.35)]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ aspectRatio: 1.586, borderRadius: 18, padding: 16, justifyContent: 'space-between', overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' }}
      >
        {/* Brilho do plástico. */}
        <LinearGradient
          colors={['rgba(255,255,255,0.22)', 'rgba(255,255,255,0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.7, y: 0.6 }}
          style={{ position: 'absolute', top: -60, left: -40, width: '120%', height: '75%', borderRadius: 200, transform: [{ rotate: '-12deg' }] }}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <LogoBanco bank={banco} name={nomeDoBanco} size="sm" />
            <Text style={{ color: tinta, fontWeight: '700', fontSize: 15 }}>{banco?.name ?? nomeDoBanco}</Text>
          </View>
          {nivel === null ? null : <Text style={{ color: tinta, opacity: 0.85, fontSize: 12, fontWeight: '600', letterSpacing: 2 }}>{nivel.toUpperCase()}</Text>}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Chip />
          <Nfc size={20} color={tinta} style={{ opacity: 0.8 }} />
        </View>
        <Text style={{ color: tinta, fontSize: 16, letterSpacing: 2.5, fontFamily: 'SpaceGrotesk_500Medium' }}>•••• •••• •••• {final ?? '••••'}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text numberOfLines={1} style={{ color: tinta, fontSize: 13, fontWeight: '600', letterSpacing: 1 }}>
              {(titular ?? '').toUpperCase()}
            </Text>
            {rodape === undefined ? null : <Text style={{ color: tinta, opacity: 0.7, fontSize: 11 }}>{rodape}</Text>}
          </View>
          <Bandeira marca={marca} tinta={tinta} />
        </View>
      </LinearGradient>
    </View>
  );
}
