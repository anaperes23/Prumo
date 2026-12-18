// Entrar no Prumo (nativo): e-mail ou celular + senha.
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '../src/texto';
import { SafeAreaView } from 'react-native-safe-area-context';

import { isValidEmail } from '../../src/lib/core/onboarding';
import { toE164 } from '../../src/lib/core/phone-mask';
import { toAccountEmail } from '../../src/lib/phone';
import { supabase } from '../src/supabase';
import { site } from '../src/tela';
import { cor, raio } from '../src/theme';
import { Botao } from '../src/ui';

function erroAmigavel(mensagem: string): string {
  const texto = mensagem.toLowerCase();
  if (texto.includes('invalid login credentials')) {
    return 'E-mail, celular ou senha incorretos.';
  }
  if (texto.includes('email not confirmed')) {
    return 'Confirme seu e-mail pelo link que enviamos e tente de novo.';
  }
  if (texto.includes('rate limit') || texto.includes('security purposes')) {
    return 'Aguarde um minuto antes de tentar de novo.';
  }
  return 'Não deu certo agora. Confira os dados e tente de novo.';
}

// Contas antigas entram com o celular (endereço interno); as novas, com e-mail.
function enderecoDeLogin(texto: string): string | null {
  const limpo = texto.trim();
  if (isValidEmail(limpo)) {
    return limpo.toLowerCase();
  }
  const celular = toE164(limpo);
  return celular === null ? null : toAccountEmail(celular);
}

export default function Entrar(): React.JSX.Element {
  const [login, setLogin] = useState('');
  const [senha, setSenha] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [problema, setProblema] = useState('');

  async function entrar(): Promise<void> {
    const email = enderecoDeLogin(login);
    if (email === null || senha === '') {
      setProblema('Digite seu e-mail (ou celular) e a senha.');
      return;
    }
    setEnviando(true);
    setProblema('');
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha });
    setEnviando(false);
    if (error === null) {
      if (router.canDismiss()) {
        router.dismissAll();
      }
      router.replace('/inicio');
    } else {
      setProblema(erroAmigavel(error.message));
    }
  }

  return (
    <SafeAreaView style={estilos.tela}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={estilos.corpo}>
        <Pressable
          hitSlop={12}
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/boas-vindas');
            }
          }}
        >
          <Text style={estilos.marca}>‹ Voltar</Text>
        </Pressable>
        <Text style={estilos.titulo}>Entrar no Prumo</Text>
        <View style={estilos.grupo}>
          <Text style={estilos.legenda}>E-mail ou celular</Text>
          <TextInput
            style={estilos.campo}
            value={login}
            onChangeText={setLogin}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
            keyboardType="email-address"
            placeholderTextColor={cor.suave}
          />
        </View>
        <View style={estilos.grupo}>
          <Text style={estilos.legenda}>Senha</Text>
          <TextInput
            style={estilos.campo}
            value={senha}
            onChangeText={setSenha}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            onSubmitEditing={() => {
              void entrar();
            }}
          />
        </View>
        {problema === '' ? null : <Text style={estilos.problema}>{problema}</Text>}
        <Botao
          titulo={enviando ? 'Entrando…' : 'Entrar'}
          desativado={enviando}
          onPress={() => {
            void entrar();
          }}
        />
        <View style={{ flex: 1 }} />
        <Pressable
          onPress={() => {
            router.push(site('/cadastro'));
          }}
        >
          <Text style={estilos.rodape}>
            Ainda não tem conta? <Text style={{ color: cor.lima }}>Criar conta</Text>
          </Text>
        </Pressable>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.tinta },
  corpo: { flex: 1, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 16, gap: 20 },
  marca: { color: cor.lima, fontSize: 16 },
  titulo: { color: cor.branco, fontSize: 28, fontWeight: '600', fontFamily: 'display' },
  grupo: { gap: 8 },
  legenda: { color: cor.suave, fontSize: 14 },
  campo: {
    height: 48,
    borderRadius: raio.campo,
    borderWidth: 1,
    borderColor: cor.campoBorda,
    backgroundColor: cor.campo,
    paddingHorizontal: 16,
    color: cor.branco,
    fontSize: 16,
  },
  problema: { color: cor.coral, fontSize: 14 },
  rodape: { color: cor.suave, fontSize: 14, textAlign: 'center' },
});
