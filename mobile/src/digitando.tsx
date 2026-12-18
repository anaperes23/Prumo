// Balão de "digitando…" do agente: três pontinhos que sobem e descem, como num chat de conversa.
import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, View } from 'react-native';

import { Text } from './texto';
import { cor, raio } from './theme';

function Ponto({ atraso }: Readonly<{ atraso: number }>): React.JSX.Element {
  const valor = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const ciclo = Animated.loop(
      Animated.sequence([
        Animated.delay(atraso),
        Animated.timing(valor, { toValue: 1, duration: 280, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(valor, { toValue: 0, duration: 280, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.delay(560 - atraso),
      ]),
    );
    ciclo.start();
    return () => ciclo.stop();
  }, [atraso, valor]);
  return (
    <Animated.View
      style={{
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: cor.lilas,
        opacity: valor.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }),
        transform: [{ translateY: valor.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) }],
      }}
    />
  );
}

export function Digitando({ nome, foto }: Readonly<{ nome: string; foto: string }>): React.JSX.Element {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, alignSelf: 'flex-start' }}>
      <Image source={{ uri: foto }} style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: cor.violeta }} />
      <View style={{ gap: 4 }}>
        <View
          style={{
            flexDirection: 'row',
            gap: 5,
            paddingHorizontal: 16,
            paddingVertical: 14,
            borderRadius: raio.card,
            borderBottomLeftRadius: 6,
            backgroundColor: 'rgba(255,255,255,0.08)',
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.10)',
          }}
        >
          <Ponto atraso={0} />
          <Ponto atraso={160} />
          <Ponto atraso={320} />
        </View>
        <Text style={{ color: cor.suave, fontSize: 12 }}>{nome} está digitando…</Text>
      </View>
    </View>
  );
}
