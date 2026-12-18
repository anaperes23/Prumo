// Conversa com a Julia (ou o Nick), nativa. A conversa vive só nesta tela; o que muda dados
// vem como proposta e só acontece com o "ok" da pessoa.
import { useQueryClient } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { ArrowLeftRight, ArrowRight, ArrowUp, Bell, ChevronLeft, CircleHelp, Lightbulb, Pencil, TrendingDown } from 'lucide-react-native';
import { Suspense, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { categoryName } from '../../src/lib/core/categories';
import { formatCents } from '../../src/lib/core/money';
import type { AgentAnswer, AgentProposal } from '../../src/lib/data/agent.functions';
import { AppProvider, useApp } from '../../src/lib/data/app-context';
import { AGENT_IMAGES } from '../../src/lib/images';
import { shortDate } from '../../src/lib/data/views';
import { acao } from '../src/api';
import { ProtegeErro } from '../src/erro';
import { Digitando } from '../src/digitando';
import { Markdown } from '../src/markdown';
import { useSessao } from '../src/sessao';
import { Carregando } from '../src/tela';
import { Text } from '../src/texto';
import { cor, raio, SITE } from '../src/theme';

const ATALHOS = [
  { nome: 'Anotar', icone: Pencil, exemplo: 'Gastei 45 no mercado' },
  { nome: 'Perguntar', icone: CircleHelp, exemplo: 'Posso gastar 300 no sábado?' },
  { nome: 'Explicar', icone: Lightbulb, exemplo: 'Por que minha fatura está tão alta?' },
  { nome: 'Investimentos', icone: TrendingDown, exemplo: 'O que está caindo na minha carteira?' },
  { nome: 'Lembrar', icone: Bell, exemplo: 'Me lembra do aluguel dia 10' },
  { nome: 'Corrigir', icone: ArrowLeftRight, exemplo: 'iFood é Lazer' },
] as const;

interface Item {
  readonly id: string;
  readonly papel: 'user' | 'assistant';
  readonly texto: string;
  readonly proposta: AgentProposal | null;
}

let contador = 0;
function novoId(): string {
  contador += 1;
  return `${String(Date.now())}-${String(contador)}`;
}

export default function Conversa(): React.JSX.Element {
  const { sessao } = useSessao();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: cor.tinta }} edges={['top']}>
      {sessao === null ? (
        <Carregando />
      ) : (
        <ProtegeErro>
          <AppProvider userId={sessao.user.id}>
            <Suspense fallback={<Carregando />}>
              <Chat />
            </Suspense>
          </AppProvider>
        </ProtegeErro>
      )}
    </SafeAreaView>
  );
}

function Chat(): React.JSX.Element {
  const app = useApp();
  const queryClient = useQueryClient();
  const margem = useSafeAreaInsets();
  const nome = app.me.profile.agent === 'nick' ? 'Nick' : 'Julia';
  const pedir = nome === 'Nick' ? 'ao Nick' : 'à Julia';
  const [mensagens, setMensagens] = useState<ReadonlyArray<Item>>([]);
  const [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [problema, setProblema] = useState('');
  const rolagem = useRef<ScrollViewInstance>(null);

  async function enviar(): Promise<void> {
    const mensagem = texto.trim();
    if (mensagem === '' || ocupado) {
      return;
    }
    setOcupado(true);
    setProblema('');
    const historico = mensagens.slice(-20).map((m) => ({ role: m.papel, content: m.texto }));
    setMensagens((atual) => [...atual, { id: novoId(), papel: 'user', texto: mensagem, proposta: null }]);
    setTexto('');
    const resposta = await acao<AgentAnswer>('agente', { text: mensagem, history: historico }).catch(() => null);
    if (resposta !== null && resposta.ok) {
      setMensagens((atual) => [...atual, { id: novoId(), papel: 'assistant', texto: resposta.content, proposta: resposta.proposal }]);
    } else {
      setProblema('A mensagem não foi enviada. Tente de novo.');
    }
    setOcupado(false);
  }

  async function decidir(item: Item, aceitar: boolean, sempre: boolean): Promise<void> {
    if (item.proposta === null) {
      return;
    }
    setOcupado(true);
    setProblema('');
    const resposta = await acao<{ ok: boolean; text: string }>('agente-decidir', {
      proposal: item.proposta,
      accept: aceitar,
      always: sempre,
    }).catch(() => null);
    if (resposta !== null && resposta.ok) {
      const feita: AgentProposal = { ...item.proposta, status: aceitar ? 'feita' : 'descartada' };
      setMensagens((atual) => [
        ...atual.map((m) => (m.id === item.id ? { ...m, proposta: feita } : m)),
        { id: novoId(), papel: 'assistant', texto: resposta.text, proposta: null },
      ]);
      await queryClient.invalidateQueries();
    } else {
      setProblema('Não deu para concluir. Tente de novo.');
    }
    setOcupado(false);
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        ref={rolagem}
        contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 24 }}
        onContentSizeChange={() => rolagem.current?.scrollToEnd({ animated: true })}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable onPress={() => router.back()} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 8 }}>
          <ChevronLeft size={20} color={cor.branco} />
          <Text style={{ color: cor.branco, fontSize: 17, fontWeight: '600' }}>Início</Text>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <LinearGradient colors={[cor.violeta, cor.lilas]} style={estilos.avatar}>
            <Image source={{ uri: `${SITE}${nome === 'Nick' ? AGENT_IMAGES.nick : AGENT_IMAGES.julia}` }} style={{ width: 72, height: 72 }} />
          </LinearGradient>
          <View style={{ flex: 1 }}>
            <Text style={{ color: cor.branco, fontSize: 28, fontWeight: '600', fontFamily: 'display' }}>Peça {pedir}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ color: cor.suave, fontSize: 14 }}>Assistente virtual do Prumo</Text>
              <Text style={estilos.ia}>IA</Text>
            </View>
          </View>
        </View>

        {mensagens.length === 0 ? (
          <>
            <Text style={{ color: cor.claro, fontSize: 17, lineHeight: 26 }}>
              {nome} anota, responde, explica, cria e lembra. Antes de mudar algo, pede o seu ok.
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {ATALHOS.map((a) => {
                const Icone = a.icone;
                return (
                  <Pressable key={a.nome} onPress={() => setTexto(a.exemplo)} style={estilos.atalho}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Icone size={16} color={cor.lima} />
                      <Text style={{ color: cor.branco, fontSize: 16, fontWeight: '600', fontFamily: 'display' }}>{a.nome}</Text>
                    </View>
                    <Text style={{ color: cor.claro, fontSize: 14, lineHeight: 19 }}>{a.exemplo}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={{ color: cor.suave, fontSize: 14, lineHeight: 21 }}>
              {nome} é inteligência artificial e só entende o pedido: os valores das respostas são calculados pelo Prumo.{' '}
              <Text style={{ color: cor.lilas, fontWeight: '600', textDecorationLine: 'underline' }} onPress={() => router.navigate('/perfil')}>
                Trocar de assistente
              </Text>
            </Text>
          </>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {ATALHOS.map((a) => {
              const Icone = a.icone;
              return (
                <Pressable key={a.nome} onPress={() => setTexto(a.exemplo)} style={estilos.chip}>
                  <Icone size={14} color={cor.lima} />
                  <Text style={{ color: cor.branco, fontSize: 13 }}>{a.nome}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {mensagens.map((m) => (
          <Mensagem key={m.id} item={m} ocupado={ocupado} escondido={app.hidden} aoDecidir={(aceitar, sempre) => void decidir(m, aceitar, sempre)} agente={{ nome, foto: `${SITE}${nome === 'Nick' ? AGENT_IMAGES.nick : AGENT_IMAGES.julia}` }} />
        ))}
        {ocupado ? <Digitando nome={nome} foto={`${SITE}${nome === 'Nick' ? AGENT_IMAGES.nick : AGENT_IMAGES.julia}`} /> : null}
      </ScrollView>

      <View style={[estilos.rodape, { paddingBottom: Math.max(16, margem.bottom) }]}>
        {problema === '' ? null : <Text style={{ color: cor.coral, fontSize: 13 }}>{problema}</Text>}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TextInput
            value={texto}
            onChangeText={setTexto}
            maxLength={500}
            placeholder={`Peça ${pedir}`}
            placeholderTextColor={cor.suave}
            onSubmitEditing={() => void enviar()}
            returnKeyType="send"
            style={estilos.campo}
          />
          <Pressable onPress={() => void enviar()} disabled={ocupado || texto.trim() === ''} style={[estilos.enviar, ocupado || texto.trim() === '' ? { opacity: 0.4 } : null]}>
            <ArrowUp size={24} color={cor.tinta} />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

// Fotinha e nome do agente no topo de cada resposta.
function Assinatura({ nome, foto }: Readonly<{ nome: string; foto: string }>): React.JSX.Element {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <LinearGradient colors={[cor.violeta, cor.lilas]} style={{ width: 28, height: 28, borderRadius: 14, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        <Image source={{ uri: foto }} style={{ width: 28, height: 28 }} />
      </LinearGradient>
      <Text style={{ color: cor.lilas, fontSize: 13, fontWeight: '700' }}>{nome}</Text>
    </View>
  );
}

function Mensagem({
  item,
  ocupado,
  escondido,
  aoDecidir,
  agente,
}: Readonly<{
  item: Item;
  ocupado: boolean;
  escondido: boolean;
  aoDecidir: (aceitar: boolean, sempre: boolean) => void;
  agente: { nome: string; foto: string };
}>): React.JSX.Element {
  const [sempre, setSempre] = useState(false);
  if (item.papel === 'user') {
    return (
      <View style={[estilos.balao, estilos.meu]}>
        <Text style={estilos.balaoTexto}>{item.texto}</Text>
      </View>
    );
  }
  const p = item.proposta;
  if (p === null) {
    return (
      <View style={[estilos.balao, estilos.dela, { gap: 10 }]}>
        <Assinatura {...agente} />
        <Markdown texto={item.texto} />
      </View>
    );
  }
  return (
    <View style={[estilos.balao, estilos.dela, { gap: 10 }]}>
      <Assinatura {...agente} />
      <Markdown texto={item.texto} />
      <Proposta proposta={p} escondido={escondido} />
      {p.action === 'categorizar' && p.status === 'proposta' ? (
        <Pressable onPress={() => setSempre(!sempre)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={[estilos.caixinha, sempre ? { backgroundColor: cor.lima, borderColor: cor.lima } : null]} />
          <Text style={{ color: cor.claro, fontSize: 12 }}>Fazer o mesmo nas próximas dessa loja</Text>
        </Pressable>
      ) : null}
      {p.status === 'proposta' ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable disabled={ocupado} onPress={() => aoDecidir(true, sempre)} style={[estilos.sim, ocupado ? { opacity: 0.4 } : null]}>
            <Text style={{ color: cor.tinta, fontSize: 13, fontWeight: '600' }}>
              {p.action === 'lembrete' ? 'Criar lembrete' : p.action === 'categorizar' ? 'Mudar' : 'Confirmar'}
            </Text>
          </Pressable>
          <Pressable disabled={ocupado} onPress={() => aoDecidir(false, false)} style={[estilos.nao, ocupado ? { opacity: 0.4 } : null]}>
            <Text style={{ color: cor.branco, fontSize: 13 }}>Agora não</Text>
          </Pressable>
        </View>
      ) : (
        <Text style={{ fontSize: 12, color: p.status === 'feita' ? cor.lima : cor.suave }}>{p.status === 'feita' ? 'Feito' : 'Descartado'}</Text>
      )}
    </View>
  );
}

function Proposta({ proposta: p, escondido }: Readonly<{ proposta: AgentProposal; escondido: boolean }>): React.JSX.Element {
  const dinheiro = (cents: number): string => (escondido ? 'R$ •••' : formatCents(cents));
  if (p.action === 'lembrete') {
    return (
      <View style={[estilos.cartao, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
        <Bell size={18} color={cor.lima} />
        <View>
          <Text style={{ color: cor.branco, fontSize: 13, fontWeight: '600' }}>{p.title}</Text>
          <Text style={{ color: cor.suave, fontSize: 12 }}>
            {p.monthlyDay === null ? `${shortDate(p.date)} · 09:00` : `Todo dia ${String(p.monthlyDay)} · 09:00`}
          </Text>
        </View>
      </View>
    );
  }
  if (p.action === 'categorizar') {
    return (
      <View style={[estilos.cartao, { gap: 8 }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: cor.branco, fontSize: 13, fontWeight: '600' }}>
              {p.description}
            </Text>
            <Text style={{ color: cor.suave, fontSize: 12 }}>{shortDate(p.date)}</Text>
          </View>
          <Text style={{ color: cor.branco, fontSize: 15, fontWeight: '600', fontFamily: 'display' }}>{dinheiro(p.amountCents)}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={[estilos.pilula, { color: cor.suave, textDecorationLine: 'line-through' }]}>{categoryName(p.fromCategoryId)}</Text>
          <ArrowRight size={14} color={cor.suave} />
          <Text style={[estilos.pilula, { backgroundColor: cor.lilas, color: cor.tinta, fontWeight: '600' }]}>{categoryName(p.categoryId)}</Text>
        </View>
      </View>
    );
  }
  return (
    <View style={[estilos.cartao, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }]}>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: cor.branco, fontSize: 13, fontWeight: '600' }}>
          {p.description}
        </Text>
        <Text style={{ color: cor.suave, fontSize: 12 }}>
          {categoryName(p.categoryId)} · {shortDate(p.date)}
        </Text>
      </View>
      <Text style={{ color: cor.branco, fontSize: 15, fontWeight: '600', fontFamily: 'display' }}>{dinheiro(p.amountCents)}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  avatar: { width: 72, height: 72, borderRadius: 36, overflow: 'hidden', borderWidth: 3, borderColor: cor.lima },
  ia: { color: cor.lilas, fontSize: 12, fontWeight: '600', backgroundColor: 'rgba(140,107,255,0.25)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  atalho: {
    width: '47%',
    minHeight: 88,
    gap: 6,
    padding: 14,
    borderRadius: raio.card,
    backgroundColor: cor.vidro,
    borderWidth: 1,
    borderColor: cor.vidroBorda,
  },
  chip: { height: 36, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: 999, backgroundColor: cor.vidro, borderWidth: 1, borderColor: cor.vidroBorda },
  balao: { maxWidth: '90%', paddingHorizontal: 14, paddingVertical: 10 },
  meu: { alignSelf: 'flex-end', backgroundColor: cor.violeta, borderRadius: 18, borderBottomRightRadius: 4 },
  dela: { alignSelf: 'flex-start', backgroundColor: cor.vidro, borderWidth: 1, borderColor: cor.vidroBorda, borderRadius: 18, borderBottomLeftRadius: 4 },
  balaoTexto: { color: cor.branco, fontSize: 14, lineHeight: 20 },
  cartao: { backgroundColor: 'rgba(0,0,0,0.2)', borderRadius: raio.campo, paddingHorizontal: 12, paddingVertical: 10 },
  pilula: { fontSize: 12, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, overflow: 'hidden' },
  caixinha: { width: 16, height: 16, borderRadius: 4, borderWidth: 1, borderColor: cor.suave },
  sim: { height: 36, paddingHorizontal: 16, borderRadius: 999, backgroundColor: cor.lima, justifyContent: 'center' },
  nao: { height: 36, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', justifyContent: 'center' },
  rodape: { gap: 8, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)', backgroundColor: 'rgba(20,18,58,0.95)' },
  campo: { flex: 1, height: 56, borderRadius: 999, borderWidth: 2, borderColor: 'rgba(140,107,255,0.6)', backgroundColor: 'rgba(0,0,0,0.2)', paddingHorizontal: 20, color: cor.branco, fontSize: 16, fontFamily: 'Inter_400Regular' },
  enviar: { width: 56, height: 56, borderRadius: 28, backgroundColor: cor.lima, alignItems: 'center', justifyContent: 'center' },
});
