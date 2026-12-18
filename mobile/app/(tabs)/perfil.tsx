// Perfil nativo (como no site), com a área de Contas: saldo e bancos conectados.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { ChevronRight, Eye, EyeOff } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, View } from 'react-native';

import { hideEmail, hidePhone } from '../../../src/lib/core/phone-mask';
import { useApp } from '../../../src/lib/data/app-context';
import { avatarUrl } from '../../../src/lib/data/queries';
import { updatedLabel, useBalances } from '../../../src/lib/data/views';
import { supabase } from '../../src/supabase';
import { acao } from '../../src/api';
import { useConectar } from '../../src/conectar';
import { Tela } from '../../src/tela';
import { Text } from '../../src/texto';
import { cor } from '../../src/theme';
import { Dinheiro, LogoBanco, Rotulo, separador, Vidro } from '../../src/ui';

export default function Perfil(): React.JSX.Element {
  return (
    <Tela>
      <Conteudo />
    </Tela>
  );
}

function Linha({ texto, onPress, extra }: Readonly<{ texto: string; onPress: () => void; extra?: React.ReactNode }>): React.JSX.Element {
  return (
    <Pressable onPress={onPress} style={[separador, estilos.linha]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
        <Text style={{ color: cor.branco, fontSize: 14 }}>{texto}</Text>
        {extra}
      </View>
      <ChevronRight size={16} color={cor.suave} />
    </Pressable>
  );
}

function Conteudo(): React.JSX.Element {
  const app = useApp();
  const perfil = app.me.profile;
  const queryClient = useQueryClient();
  const saldos = useBalances();
  const [copiado, setCopiado] = useState(false);
  const [agente, setAgente] = useState<'julia' | 'nick'>(perfil.agent === 'nick' ? 'nick' : 'julia');
  const foto = useQuery({ queryKey: ['avatar', perfil.avatar_path], queryFn: () => avatarUrl(perfil.avatar_path) });
  const convites = app.sharing.requestsToMe.length;
  const conectar = useConectar();
  const [problema, setProblema] = useState('');
  const [enviandoFoto, setEnviandoFoto] = useState(false);

  async function trocarFoto(): Promise<void> {
    setProblema('');
    const escolha = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    const imagem = escolha.canceled ? undefined : escolha.assets[0];
    if (imagem === undefined) {
      return;
    }
    if ((imagem.fileSize ?? 0) > 5 * 1024 * 1024) {
      setProblema('Escolha uma imagem de até 5 MB.');
      return;
    }
    setEnviandoFoto(true);
    const caminho = `${app.userId}/foto-${String(Date.now())}`;
    const bytes = await fetch(imagem.uri).then((r) => r.arrayBuffer());
    const { error } = await supabase.storage.from('avatars').upload(caminho, bytes, { contentType: imagem.mimeType ?? 'image/jpeg', upsert: true });
    if (error === null) {
      if (perfil.avatar_path !== null) {
        await supabase.storage.from('avatars').remove([perfil.avatar_path]);
      }
      await supabase.from('profiles').update({ avatar_path: caminho }).eq('user_id', app.userId);
      await queryClient.invalidateQueries();
    } else {
      setProblema('Não deu para enviar a foto.');
    }
    setEnviandoFoto(false);
  }

  function excluirConta(): void {
    Alert.alert(
      'Excluir sua conta?',
      'Excluir a conta desconecta seus bancos e apaga seus dados do Prumo. Isso não pode ser desfeito.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: () => {
            void acao<{ ok: boolean; problem?: string | null }>('conta-excluir')
              .then(async (r) => {
                if (r.ok) {
                  await sair();
                } else {
                  setProblema(r.problem ?? 'Não deu para excluir agora.');
                }
              })
              .catch(() => setProblema('Não deu para excluir agora.'));
          },
        },
      ],
    );
  }

  async function atualizar(valores: { agent?: string; hide_values?: boolean }): Promise<void> {
    await supabase.from('profiles').update(valores).eq('user_id', app.userId);
    await queryClient.invalidateQueries();
  }

  async function sair(): Promise<void> {
    await supabase.auth.signOut();
    queryClient.clear();
    router.replace('/boas-vindas');
  }

  return (
    <>
      <View style={{ alignItems: 'center', gap: 12, paddingTop: 12 }}>
        <Pressable onPress={() => void trocarFoto()} style={{ opacity: enviandoFoto ? 0.5 : 1 }}>
          {foto.data === null || foto.data === undefined ? (
            <View style={estilos.inicial}>
              <Text style={{ color: cor.tinta, fontSize: 26, fontWeight: '700' }}>{(perfil.display_name ?? 'P').trim().charAt(0).toUpperCase()}</Text>
            </View>
          ) : (
            <Image source={{ uri: foto.data }} style={{ width: 64, height: 64, borderRadius: 32 }} />
          )}
        </Pressable>
        <Pressable onPress={() => void trocarFoto()}>
          <Text style={{ color: cor.lima, fontSize: 12 }}>{enviandoFoto ? 'Enviando…' : 'Trocar foto'}</Text>
        </Pressable>
        <Text style={{ color: cor.branco, fontSize: 24, fontWeight: '600', fontFamily: 'display' }}>{perfil.display_name ?? 'Você'}</Text>
        <View style={estilos.id}>
          <Text style={{ color: cor.suave, fontSize: 12 }}>ID Prumo</Text>
          <Text style={{ color: cor.branco, fontSize: 14, fontWeight: '600', fontFamily: 'display', letterSpacing: 1 }}>{perfil.prumo_id}</Text>
          <Pressable
            onPress={() => {
              void Clipboard.setStringAsync(perfil.prumo_id).then(() => {
                setCopiado(true);
              });
            }}
            style={estilos.copiar}
          >
            <Text style={{ color: cor.tinta, fontSize: 12, fontWeight: '600' }}>{copiado ? 'Copiado' : 'Copiar'}</Text>
          </Pressable>
        </View>
      </View>

      <Vidro style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Rotulo>Contas</Rotulo>
          <Rotulo>{updatedLabel(saldos.lastUpdate)}</Rotulo>
        </View>
        <Dinheiro cents={saldos.totalCents} escondido={app.hidden} style={{ fontSize: 24, fontWeight: '600' }} />
        <Rotulo>
          {saldos.counted} {saldos.counted === 1 ? 'conta' : 'contas'} em {saldos.banks} {saldos.banks === 1 ? 'banco' : 'bancos'}
        </Rotulo>
        {saldos.bankBrands.length === 0 ? null : (
          <View style={{ flexDirection: 'row' }}>
            {saldos.bankBrands.slice(0, 6).map((marca, i) => (
              <View key={marca.id} style={{ marginLeft: i === 0 ? 0 : -8 }}>
                <LogoBanco bank={marca} name={marca.name} size="sm" ring />
              </View>
            ))}
          </View>
        )}
        <Linha texto="Bancos conectados" onPress={() => router.push('/contas')} />
        <Linha texto="+ Conectar banco" onPress={() => conectar.abrir(null)} />
      </Vidro>

      <Vidro style={{ gap: 12 }}>
        <Rotulo>Agente e contato</Rotulo>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(['julia', 'nick'] as const).map((opcao) => (
            <Pressable
              key={opcao}
              onPress={() => {
                setAgente(opcao);
                void atualizar({ agent: opcao });
              }}
              style={[estilos.agente, agente === opcao ? { backgroundColor: cor.lima, borderColor: cor.lima } : null]}
            >
              <Text style={{ color: agente === opcao ? cor.tinta : cor.branco, fontWeight: '600' }}>{opcao === 'nick' ? 'Nick' : 'Julia'}</Text>
            </Pressable>
          ))}
        </View>
        <View>
          <Text style={{ color: cor.branco, fontSize: 14 }}>WhatsApp</Text>
          <Rotulo>{perfil.phone_e164 === null ? 'Sem celular' : hidePhone(perfil.phone_e164)}</Rotulo>
        </View>
        <View>
          <Text style={{ color: cor.branco, fontSize: 14 }}>E-mail</Text>
          <Rotulo>{perfil.email === null ? 'Sem e-mail' : hideEmail(perfil.email)}</Rotulo>
        </View>
      </Vidro>

      <Vidro style={{ gap: 0 }}>
        <Rotulo>Dados</Rotulo>
        <Pressable onPress={() => void atualizar({ hide_values: !perfil.hide_values })} style={[separador, estilos.linha]}>
          <Text style={{ color: cor.branco, fontSize: 14 }}>{perfil.hide_values ? 'Mostrar valores' : 'Esconder valores'}</Text>
          {perfil.hide_values ? <Eye size={16} color={cor.suave} /> : <EyeOff size={16} color={cor.suave} />}
        </Pressable>
        <Linha
          texto="Conta compartilhada"
          onPress={() => router.push('/compartilhar')}
          extra={
            convites > 0 ? (
              <Text style={estilos.convite}>
                {convites} convite
              </Text>
            ) : undefined
          }
        />
        <Linha texto="Privacidade" onPress={() => router.push({ pathname: '/documento', params: { qual: 'privacidade' } })} />
        <Linha texto="Termos de uso" onPress={() => router.push({ pathname: '/documento', params: { qual: 'termos' } })} />
      </Vidro>

      {problema === '' && conectar.problema === '' ? null : <Text style={{ color: cor.coral, fontSize: 13 }}>{problema === '' ? conectar.problema : problema}</Text>}
      <Pressable onPress={() => void sair()} style={estilos.sair}>
        <Text style={{ color: cor.branco, fontSize: 16, fontWeight: '700' }}>Sair</Text>
      </Pressable>
      <Pressable onPress={excluirConta} style={{ alignSelf: 'center', paddingVertical: 8 }}>
        <Text style={{ color: cor.coral, fontSize: 13 }}>Excluir minha conta</Text>
      </Pressable>
    </>
  );
}

const estilos = StyleSheet.create({
  inicial: { width: 64, height: 64, borderRadius: 32, backgroundColor: cor.lima, alignItems: 'center', justifyContent: 'center' },
  id: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 999,
    paddingVertical: 6,
    paddingRight: 6,
    paddingLeft: 16,
    backgroundColor: cor.vidro,
    borderWidth: 1,
    borderColor: cor.vidroBorda,
  },
  copiar: { backgroundColor: cor.lima, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  linha: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  agente: { flex: 1, height: 44, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', alignItems: 'center', justifyContent: 'center' },
  convite: { color: cor.tinta, backgroundColor: cor.coral, fontSize: 12, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, overflow: 'hidden' },
  sair: { height: 52, borderRadius: 999, backgroundColor: cor.vidro, borderWidth: 1, borderColor: cor.vidroBorda, alignItems: 'center', justifyContent: 'center' },
});
