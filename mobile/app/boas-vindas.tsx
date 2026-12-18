// Primeira tela (como a do site): marca, frase e os botões Criar conta / Já tenho conta.
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../src/texto';
import { SafeAreaView } from 'react-native-safe-area-context';

import { site } from '../src/tela';
import { cor } from '../src/theme';
import { Botao, Logo } from '../src/ui';

const DESCRICAO =
  'Saldos, cartões, gastos e investimentos de todos os seus bancos em um só lugar, com a Julia ou o Nick no seu WhatsApp.';

export default function BoasVindas(): React.JSX.Element {
  return (
    <SafeAreaView style={estilos.tela}>
      <View style={estilos.fundo1} />
      <View style={estilos.fundo2} />
      <View style={estilos.marca}>
        <Logo />
        <Text style={estilos.nome}>prumo</Text>
      </View>
      <View style={{ flex: 1 }} />
      <View style={{ gap: 16, paddingBottom: 12 }}>
        <Text style={estilos.titulo}>Seu dinheiro no prumo.</Text>
        <Text style={estilos.texto}>{DESCRICAO}</Text>
        <View style={{ gap: 12, marginTop: 24 }}>
          <Botao
            titulo="Criar conta"
            onPress={() => {
              router.push(site('/cadastro'));
            }}
          />
          <Pressable
            onPress={() => {
              router.push('/entrar');
            }}
            style={({ pressed }) => [estilos.vidro, pressed ? { opacity: 0.7 } : null]}
          >
            <Text style={{ color: cor.branco, fontSize: 16, fontWeight: '700' }}>Já tenho conta</Text>
          </Pressable>
        </View>
        <Text style={estilos.rodape}>Conexão via Open Finance, regulado pelo Banco Central.</Text>
      </View>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.tinta, paddingHorizontal: 24 },
  // Brilhos do fundo (app-fundo do site): violeta no alto e lima à direita.
  fundo1: { position: 'absolute', top: -160, left: -160, width: 420, height: 420, borderRadius: 210, backgroundColor: cor.violeta, opacity: 0.35 },
  fundo2: { position: 'absolute', top: 260, right: -180, width: 320, height: 320, borderRadius: 160, backgroundColor: cor.lima, opacity: 0.06 },
  marca: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 24 },
  nome: { color: cor.branco, fontSize: 20, fontWeight: '600', fontFamily: 'display' },
  titulo: { color: cor.branco, fontSize: 38, lineHeight: 40, fontWeight: '600', fontFamily: 'display' },
  texto: { color: cor.claro, fontSize: 16, lineHeight: 22 },
  vidro: {
    height: 52,
    borderRadius: 999,
    backgroundColor: cor.vidro,
    borderWidth: 1,
    borderColor: cor.vidroBorda,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rodape: { color: cor.suave, fontSize: 12, textAlign: 'center' },
});
