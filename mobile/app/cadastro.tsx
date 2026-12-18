// Cadastro nativo em 8 passos (como no site): nome, CPF, e-mail, celular, senha, termos,
// agente e primeiro banco. Quem já tem login continua do passo que falta.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ArrowLeft, Check } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { isValidCpf, maskCpf } from '../../src/lib/core/cpf';
import type { OnboardingStep } from '../../src/lib/core/onboarding';
import { isValidEmail, isValidName, MIN_PASSWORD, nextSignedInStep, ONBOARDING_STEPS, passwordStrength, stepNumber } from '../../src/lib/core/onboarding';
import { hidePhone, maskPhone, toE164 } from '../../src/lib/core/phone-mask';
import { meOptions } from '../../src/lib/data/queries';
import { AGENT_IMAGES } from '../../src/lib/images';
import { acao } from '../src/api';
import { useConectar } from '../src/conectar';
import { useSessao } from '../src/sessao';
import { supabase } from '../src/supabase';
import { Carregando } from '../src/tela';
import { Text } from '../src/texto';
import { cor, raio, SITE } from '../src/theme';
import { Botao, BotaoVidro, Marcar, Vidro } from '../src/ui';

interface Salvo {
  readonly ok: boolean;
  readonly problem: string | null;
}

const PROBLEMA_DE_FORMATO: Readonly<Record<OnboardingStep, string>> = {
  nome: 'Digite seu nome, com pelo menos 2 letras.',
  cpf: 'Esse CPF não é válido. Confira os números.',
  email: 'Esse e-mail não parece certo. Confira se tem @ e o domínio.',
  celular: 'Use um celular com DDD, como (11) 98765-4321.',
  senha: `A senha precisa ter pelo menos ${String(MIN_PASSWORD)} caracteres.`,
  termos: '',
  agente: '',
  banco: '',
};

const TEXTOS: Readonly<Record<OnboardingStep, { readonly titulo: string; readonly dica: string }>> = {
  nome: { titulo: 'Como você quer ser chamado?', dica: 'É assim que a Julia ou o Nick vão falar com você.' },
  cpf: {
    titulo: 'Qual é o seu CPF?',
    dica: 'Usamos para conferir se os bancos conectados estão no seu nome. Ele fica criptografado e nunca aparece para outras pessoas.',
  },
  email: { titulo: 'Qual é o seu e-mail?', dica: 'Você entra no Prumo com ele.' },
  celular: { titulo: 'Qual é o seu celular?', dica: 'Com DDD. É o número do WhatsApp para conversar com seu agente.' },
  senha: { titulo: 'Crie uma senha', dica: `Pelo menos ${String(MIN_PASSWORD)} caracteres, misturando letras e números.` },
  termos: { titulo: 'Termos e privacidade', dica: 'O Prumo só lê seus dados. Ninguém movimenta seu dinheiro por aqui.' },
  agente: {
    titulo: 'Quem vai te acompanhar?',
    dica: 'Os dois têm o mesmo acesso aos seus dados. Muda só o jeito de conversar. Dá para trocar depois no Perfil.',
  },
  banco: {
    titulo: 'Conecte seu primeiro banco',
    dica: 'Você autoriza no app do seu banco. O Prumo só lê seus dados e nunca movimenta dinheiro.',
  },
};

const AGENTES = [
  { id: 'julia', nome: 'Julia', texto: 'Explica com calma e sugere próximos passos.' },
  { id: 'nick', nome: 'Nick', texto: 'Direto ao ponto, números primeiro.' },
] as const;

export default function Cadastro(): React.JSX.Element {
  const { carregando, sessao } = useSessao();
  const userId = sessao?.user.id ?? null;
  const eu = useQuery({ ...meOptions(userId ?? ''), enabled: userId !== null });
  const queryClient = useQueryClient();
  const conectar = useConectar();

  const [passo, setPasso] = useState<OnboardingStep>('nome');
  const [nome, setNome] = useState('');
  const [cpf, setCpf] = useState('');
  const [email, setEmail] = useState('');
  const [celular, setCelular] = useState('');
  const [senha, setSenha] = useState('');
  const [termos, setTermos] = useState(false);
  const [whatsapp, setWhatsapp] = useState(true);
  const [agente, setAgente] = useState<'julia' | 'nick'>('julia');
  const [ocupado, setOcupado] = useState(false);
  const [problema, setProblema] = useState('');
  const [retomado, setRetomado] = useState(false);
  const [mexeu, setMexeu] = useState(false);
  const [saindo, setSaindo] = useState(false);

  useEffect(() => {
    if (retomado || eu.data === undefined) {
      return;
    }
    const perfil = eu.data.profile;
    const proximo = nextSignedInStep({
      displayName: perfil.display_name,
      hasCpf: perfil.cpf_hash !== null,
      phone: perfil.phone_e164,
      acceptedTerms: eu.data.acceptedTerms,
      agent: perfil.agent,
      completed: perfil.onboarding_completed_at !== null,
    });
    setRetomado(true);
    if (proximo === null) {
      router.replace('/inicio');
      return;
    }
    setNome(perfil.display_name ?? '');
    setPasso(proximo);
  }, [eu.data, retomado]);

  const logado = userId !== null;
  const ordem = ONBOARDING_STEPS.filter((p) => !(logado && (p === 'email' || p === 'senha')));

  function seguir(): void {
    const proximo = ordem[ordem.indexOf(passo) + 1];
    if (proximo !== undefined) {
      setProblema('');
      setMexeu(false);
      setPasso(proximo);
    }
  }

  function voltar(): void {
    const anterior = ordem[ordem.indexOf(passo) - 1];
    if (anterior === undefined) {
      router.back();
      return;
    }
    setProblema('');
    setMexeu(false);
    setPasso(anterior);
  }

  async function criarConta(): Promise<void> {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password: senha,
      options: { data: { display_name: nome.trim() }, emailRedirectTo: `${SITE}/confirmar-email` },
    });
    if (error !== null) {
      setProblema(error.message.toLowerCase().includes('registered') ? 'Já existe uma conta com esse e-mail. Entre com ela.' : 'Não deu para criar a conta agora.');
      return;
    }
    if (data.session === null) {
      setProblema('Enviamos um link para o seu e-mail. Confirme e entre para continuar o cadastro.');
      return;
    }
    await supabase.from('profiles').update({ display_name: nome.trim(), onboarding_step: stepNumber('termos') }).eq('user_id', data.session.user.id);
    const cpfSalvo = await acao<Salvo>('cadastro-cpf', { cpf });
    const contatoSalvo = await acao<Salvo>('cadastro-contato', { email, phone: celular });
    await queryClient.invalidateQueries();
    setRetomado(true);
    if (!cpfSalvo.ok || !contatoSalvo.ok) {
      setProblema(cpfSalvo.problem ?? contatoSalvo.problem ?? '');
      setPasso(cpfSalvo.ok ? 'celular' : 'cpf');
      return;
    }
    setPasso('termos');
  }

  async function avancar(): Promise<void> {
    if (ocupado) {
      return;
    }
    setOcupado(true);
    setProblema('');
    try {
      if (passo === 'nome') {
        if (userId !== null) {
          await supabase.from('profiles').update({ display_name: nome.trim() }).eq('user_id', userId);
        }
        seguir();
      } else if (passo === 'cpf') {
        const r = logado ? await acao<Salvo>('cadastro-cpf', { cpf }) : await acao<Salvo>('cadastro-conferir', { field: 'cpf', value: cpf });
        if (r.ok) {
          seguir();
        } else {
          setProblema(r.problem ?? '');
        }
      } else if (passo === 'email') {
        const r = await acao<Salvo>('cadastro-conferir', { field: 'email', value: email });
        if (r.ok) {
          seguir();
        } else {
          setProblema(r.problem ?? '');
        }
      } else if (passo === 'celular') {
        const r = logado ? await acao<Salvo>('cadastro-contato', { phone: celular }) : await acao<Salvo>('cadastro-conferir', { field: 'celular', value: celular });
        if (r.ok) {
          seguir();
        } else {
          setProblema(r.problem ?? '');
        }
      } else if (passo === 'senha') {
        await criarConta();
      } else if (passo === 'termos') {
        const r = await acao<Salvo>('cadastro-termos', { whatsapp: false });
        if (r.ok) {
          seguir();
        } else {
          setProblema(r.problem ?? '');
        }
      } else if (passo === 'agente' && userId !== null) {
        await supabase.from('profiles').update({ agent: agente, onboarding_step: stepNumber('banco') }).eq('user_id', userId);
        if (whatsapp) {
          await acao<Salvo>('cadastro-termos', { whatsapp: true });
        }
        seguir();
      } else {
        seguir();
      }
    } catch {
      setProblema('Não deu para conferir agora. Verifique a internet e tente de novo.');
    } finally {
      setOcupado(false);
    }
  }

  async function concluir(): Promise<void> {
    setSaindo(true);
    try {
      await acao('cadastro-concluir');
      await queryClient.invalidateQueries();
      router.dismissAll();
      router.replace('/inicio');
    } catch {
      setSaindo(false);
    }
  }

  const valido: Readonly<Record<OnboardingStep, boolean>> = {
    nome: isValidName(nome),
    cpf: isValidCpf(cpf),
    email: isValidEmail(email),
    celular: toE164(celular) !== null,
    senha: senha.length >= MIN_PASSWORD,
    termos,
    agente: true,
    banco: true,
  };
  const preenchido: Readonly<Record<OnboardingStep, boolean>> = {
    nome: mexeu && nome.trim() !== '',
    cpf: cpf.length === 14 || (mexeu && cpf !== ''),
    email: mexeu && email !== '',
    celular: mexeu && celular !== '',
    senha: mexeu && senha !== '',
    termos: false,
    agente: false,
    banco: false,
  };
  const problemaDigitado = preenchido[passo] && !valido[passo] ? PROBLEMA_DE_FORMATO[passo] : '';

  if (carregando || (logado && !retomado)) {
    return (
      <View style={{ flex: 1, backgroundColor: cor.tinta }}>
        <Carregando />
      </View>
    );
  }

  const texto = TEXTOS[passo];
  const posicao = ordem.indexOf(passo) + 1;
  const celularMostrado = eu.data?.profile.phone_e164 ?? toE164(celular);
  const forca = passwordStrength(senha);
  const campo = {
    height: 56,
    borderRadius: raio.campo,
    borderWidth: 1,
    borderColor: cor.campoBorda,
    backgroundColor: cor.campo,
    paddingHorizontal: 16,
    color: cor.branco,
    fontSize: 20,
    fontFamily: 'SpaceGrotesk_500Medium',
  } as const;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: cor.tinta }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingTop: 8, paddingBottom: 16, gap: 18 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Pressable onPress={voltar} hitSlop={10} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -8 }}>
              <ArrowLeft size={20} color={cor.branco} />
            </Pressable>
            <View style={{ flex: 1, flexDirection: 'row', gap: 4 }}>
              {ordem.map((p, i) => (
                <View key={p} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < posicao ? cor.lima : 'rgba(255,255,255,0.15)' }} />
              ))}
            </View>
            <Text style={{ color: cor.suave, fontSize: 12 }}>
              {posicao} de {ordem.length}
            </Text>
          </View>
          <Text style={{ color: cor.branco, fontSize: 26, fontWeight: '600', fontFamily: 'display', lineHeight: 32 }}>{texto.titulo}</Text>
          <Text style={{ color: cor.claro, fontSize: 14, lineHeight: 20 }}>{texto.dica}</Text>

          {passo === 'nome' ? (
            <TextInput
              autoFocus
              autoComplete="given-name"
              textContentType="givenName"
              placeholder="Seu nome"
              placeholderTextColor="rgba(255,255,255,0.35)"
              style={campo}
              value={nome}
              onBlur={() => setMexeu(true)}
              onChangeText={(t) => {
                setNome(t);
                setProblema('');
              }}
            />
          ) : null}
          {passo === 'cpf' ? (
            <TextInput
              autoFocus
              keyboardType="number-pad"
              placeholder="000.000.000-00"
              placeholderTextColor="rgba(255,255,255,0.35)"
              style={campo}
              value={cpf}
              onBlur={() => setMexeu(true)}
              onChangeText={(t) => {
                setCpf(maskCpf(t));
                setProblema('');
              }}
            />
          ) : null}
          {passo === 'email' ? (
            <TextInput
              autoFocus
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              textContentType="emailAddress"
              placeholder="voce@email.com"
              placeholderTextColor="rgba(255,255,255,0.35)"
              style={campo}
              value={email}
              onBlur={() => setMexeu(true)}
              onChangeText={(t) => {
                setEmail(t);
                setProblema('');
              }}
            />
          ) : null}
          {passo === 'celular' ? (
            <TextInput
              autoFocus
              keyboardType="phone-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
              placeholder="(11) 98765-4321"
              placeholderTextColor="rgba(255,255,255,0.35)"
              style={campo}
              value={celular}
              onBlur={() => setMexeu(true)}
              onChangeText={(t) => {
                setCelular(maskPhone(t));
                setProblema('');
              }}
            />
          ) : null}
          {passo === 'senha' ? (
            <View style={{ gap: 8 }}>
              <TextInput
                autoFocus
                secureTextEntry
                autoComplete="new-password"
                textContentType="newPassword"
                style={campo}
                value={senha}
                onBlur={() => setMexeu(true)}
                onChangeText={(t) => {
                  setSenha(t);
                  setProblema('');
                }}
              />
              <Text style={{ color: cor.suave, fontSize: 12 }}>Força: {forca === 'forte' ? 'forte' : forca === 'media' ? 'média' : 'fraca'}</Text>
            </View>
          ) : null}
          {passo === 'termos' ? (
            <Vidro style={{ gap: 12 }}>
              <Text style={{ color: cor.claro, fontSize: 14 }}>
                Leia os{' '}
                <Text style={{ color: cor.lima }} onPress={() => router.push({ pathname: '/documento', params: { qual: 'termos' } })}>
                  Termos de uso
                </Text>{' '}
                e a{' '}
                <Text style={{ color: cor.lima }} onPress={() => router.push({ pathname: '/documento', params: { qual: 'privacidade' } })}>
                  Política de privacidade
                </Text>
                .
              </Text>
              <Marcar marcado={termos} rotulo="Li e aceito os termos e a política de privacidade." onPress={() => setTermos(!termos)} />
            </Vidro>
          ) : null}
          {passo === 'agente' ? (
            <View style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                {AGENTES.map((a) => {
                  const escolhido = agente === a.id;
                  return (
                    <Pressable
                      key={a.id}
                      onPress={() => setAgente(a.id)}
                      style={{
                        flex: 1,
                        alignItems: 'center',
                        gap: 8,
                        padding: 16,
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
                        style={{ width: 80, height: 80, borderRadius: 40, borderWidth: escolhido ? 3 : 0, borderColor: cor.lima, backgroundColor: cor.violeta }}
                      />
                      <Text style={{ color: cor.branco, fontWeight: '600' }}>{a.nome}</Text>
                      <Text style={{ color: cor.suave, fontSize: 12, textAlign: 'center' }}>{a.texto}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Vidro style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: cor.branco, fontSize: 14, fontWeight: '600' }}>Conversar pelo WhatsApp</Text>
                  <Text style={{ color: cor.suave, fontSize: 12 }}>{celularMostrado === null ? 'No celular que você cadastrou' : hidePhone(celularMostrado)}</Text>
                </View>
                <Marcar marcado={whatsapp} rotulo="" onPress={() => setWhatsapp(!whatsapp)} />
              </Vidro>
            </View>
          ) : null}
          {passo === 'banco' ? (
            <View style={{ gap: 12 }}>
              <Vidro style={{ gap: 8 }}>
                <Text style={{ alignSelf: 'flex-start', backgroundColor: cor.lima, color: cor.tinta, fontSize: 12, fontWeight: '600', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4, overflow: 'hidden' }}>
                  Open Finance
                </Text>
                <Text style={{ color: cor.claro, fontSize: 14 }}>Consentimento válido por 12 meses. Você revoga quando quiser em Contas.</Text>
              </Vidro>
              {conectar.problema === '' ? null : <Text style={{ color: cor.coral, fontSize: 13 }}>{conectar.problema}</Text>}
              <Botao titulo={conectar.ocupado ? 'Abrindo…' : 'Conectar banco'} desativado={conectar.ocupado || saindo} onPress={() => conectar.abrir(null)} />
              <View style={{ flexDirection: 'row' }}>
                <BotaoVidro titulo={saindo ? 'Abrindo…' : 'Pular por agora'} desativado={saindo} onPress={() => void concluir()} />
              </View>
            </View>
          ) : null}

          {problema === '' && problemaDigitado === '' ? null : <Text style={{ color: cor.coral, fontSize: 13 }}>{problema === '' ? problemaDigitado : problema}</Text>}
          {passo === 'banco' ? null : (
            <View style={{ marginTop: 'auto' }}>
              <Botao
                titulo={ocupado ? 'Salvando…' : passo === 'agente' ? `Continuar com ${agente === 'nick' ? 'Nick' : 'Julia'}` : 'Continuar'}
                desativado={!valido[passo] || ocupado}
                onPress={() => void avancar()}
              />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
