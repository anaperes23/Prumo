// Contatos: celular (WhatsApp do agente) e e-mail, com troca. Como no cadastro, só confere o
// formato; o e-mail de login muda depois que a pessoa confirma o link enviado ao novo endereço.
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { isValidEmail } from '../../src/lib/core/onboarding';
import { maskPhone, toE164 } from '../../src/lib/core/phone-mask';
import { useApp } from '../../src/lib/data/app-context';
import { acao } from '../src/api';
import { supabase } from '../src/supabase';
import { Tela } from '../src/tela';
import { Text } from '../src/texto';
import { cor, raio, SITE } from '../src/theme';
import { Botao, Nota, Rotulo, Vidro } from '../src/ui';

interface Salvo {
  readonly ok: boolean;
  readonly problem: string | null;
}

export default function Contatos(): React.JSX.Element {
  return (
    <Tela voltar="Contatos">
      <Conteudo />
    </Tela>
  );
}

const campo = {
  height: 52,
  borderRadius: raio.campo,
  borderWidth: 1,
  borderColor: cor.campoBorda,
  backgroundColor: cor.campo,
  paddingHorizontal: 16,
  color: cor.branco,
  fontSize: 17,
  fontFamily: 'Inter_400Regular',
} as const;

function semPais(e164: string | null): string {
  return e164 === null ? '' : maskPhone(e164.replace(/^\+55/u, ''));
}

function Conteudo(): React.JSX.Element {
  const app = useApp();
  const perfil = app.me.profile;
  const queryClient = useQueryClient();
  const [celular, setCelular] = useState(semPais(perfil.phone_e164));
  const [email, setEmail] = useState(perfil.email ?? '');
  const [salvandoCelular, setSalvandoCelular] = useState(false);
  const [salvandoEmail, setSalvandoEmail] = useState(false);
  const [avisoCelular, setAvisoCelular] = useState<{ ok: boolean; texto: string } | null>(null);
  const [avisoEmail, setAvisoEmail] = useState<{ ok: boolean; texto: string } | null>(null);

  const celularMudou = toE164(celular) !== perfil.phone_e164;
  const emailMudou = email.trim().toLowerCase() !== (perfil.email ?? '');

  async function salvarCelular(): Promise<void> {
    setSalvandoCelular(true);
    setAvisoCelular(null);
    const r = await acao<Salvo>('cadastro-contato', { phone: celular }).catch(() => null);
    if (r?.ok === true) {
      setAvisoCelular({ ok: true, texto: 'Celular salvo.' });
      await queryClient.invalidateQueries();
    } else {
      setAvisoCelular({ ok: false, texto: r?.problem ?? 'Não deu para salvar agora.' });
    }
    setSalvandoCelular(false);
  }

  async function salvarEmail(): Promise<void> {
    const novo = email.trim().toLowerCase();
    setSalvandoEmail(true);
    setAvisoEmail(null);
    const r = await acao<Salvo>('cadastro-contato', { email: novo }).catch(() => null);
    if (r?.ok !== true) {
      setAvisoEmail({ ok: false, texto: r?.problem ?? 'Não deu para salvar agora.' });
      setSalvandoEmail(false);
      return;
    }
    // Quem entra com e-mail troca também o login (o Supabase pede confirmação no novo endereço).
    const { data } = await supabase.auth.getUser();
    const entraComEmail = data.user?.email !== undefined && data.user.email === perfil.email;
    if (entraComEmail) {
      const { error } = await supabase.auth.updateUser({ email: novo }, { emailRedirectTo: `${SITE}/confirmar-email` });
      setAvisoEmail(
        error === null
          ? { ok: true, texto: 'E-mail salvo. Enviamos um link para o novo endereço: confirme para passar a entrar com ele.' }
          : { ok: true, texto: 'E-mail de contato salvo. Para trocar o e-mail de login, tente de novo mais tarde.' },
      );
    } else {
      setAvisoEmail({ ok: true, texto: 'E-mail salvo.' });
    }
    await queryClient.invalidateQueries();
    setSalvandoEmail(false);
  }

  return (
    <>
      <Vidro style={{ gap: 10 }}>
        <Rotulo>Celular (WhatsApp)</Rotulo>
        <TextInput
          value={celular}
          onChangeText={(t) => {
            setCelular(maskPhone(t));
            setAvisoCelular(null);
          }}
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          placeholder="(11) 98765-4321"
          placeholderTextColor="rgba(255,255,255,0.35)"
          style={campo}
        />
        <Nota>É o número em que você conversa com seu agente pelo WhatsApp.</Nota>
        {avisoCelular === null ? null : <Text style={{ color: avisoCelular.ok ? cor.lima : cor.coral, fontSize: 13 }}>{avisoCelular.texto}</Text>}
        <Botao
          titulo={salvandoCelular ? 'Salvando…' : 'Salvar celular'}
          desativado={salvandoCelular || !celularMudou || toE164(celular) === null}
          onPress={() => void salvarCelular()}
        />
      </Vidro>

      <Vidro style={{ gap: 10 }}>
        <Rotulo>E-mail</Rotulo>
        <TextInput
          value={email}
          onChangeText={(t) => {
            setEmail(t);
            setAvisoEmail(null);
          }}
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="emailAddress"
          placeholder="voce@email.com"
          placeholderTextColor="rgba(255,255,255,0.35)"
          style={campo}
        />
        <Nota>Você entra no Prumo com ele.</Nota>
        {avisoEmail === null ? null : <Text style={{ color: avisoEmail.ok ? cor.lima : cor.coral, fontSize: 13 }}>{avisoEmail.texto}</Text>}
        <View>
          <Botao titulo={salvandoEmail ? 'Salvando…' : 'Salvar e-mail'} desativado={salvandoEmail || !emailMudou || !isValidEmail(email.trim())} onPress={() => void salvarEmail()} />
        </View>
      </Vidro>
    </>
  );
}
