// Text do app com as fontes do Prumo: Inter no texto; o peso escolhe o arquivo da fonte.
// Quem passa fontFamily (como os títulos em Space Grotesk) mantém a sua.
import { StyleSheet, Text as TextoNativo } from 'react-native';
import type { TextProps } from 'react-native';

const INTER: Readonly<Record<string, string>> = {
  '400': 'Inter_400Regular',
  normal: 'Inter_400Regular',
  '500': 'Inter_500Medium',
  '600': 'Inter_600SemiBold',
  '700': 'Inter_700Bold',
  bold: 'Inter_700Bold',
};

const GROTESK: Readonly<Record<string, string>> = {
  '400': 'SpaceGrotesk_500Medium',
  normal: 'SpaceGrotesk_500Medium',
  '500': 'SpaceGrotesk_500Medium',
  '600': 'SpaceGrotesk_600SemiBold',
  '700': 'SpaceGrotesk_700Bold',
  bold: 'SpaceGrotesk_700Bold',
};

export function Text({ style, ...resto }: Readonly<TextProps>): React.JSX.Element {
  const plano = StyleSheet.flatten(style) ?? {};
  const peso = String(plano.fontWeight ?? '400');
  const familia = plano.fontFamily === 'display' ? (GROTESK[peso] ?? 'SpaceGrotesk_600SemiBold') : (plano.fontFamily ?? INTER[peso] ?? 'Inter_400Regular');
  return <TextoNativo {...resto} style={[plano, { fontFamily: familia, fontWeight: undefined }]} />;
}
