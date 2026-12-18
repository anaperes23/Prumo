// Conta compartilhada nativa: pedidos recebidos, quem vê meus dados, de quem eu vejo, meu ID
// Prumo e pedir para ver os dados de alguém.
import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import type { ShareGrantRow, ShareRequestRow } from '../../src/integrations/supabase/types';
import type { Permission } from '../../src/lib/core/scope';
import { PERMISSIONS } from '../../src/lib/core/scope';
import { personName, useApp } from '../../src/lib/data/app-context';
import { acao } from '../src/api';
import { setScope } from '../src/scope-store';
import { Tela } from '../src/tela';
import { Text } from '../src/texto';
import { cor, raio } from '../src/theme';
import { Botao, BotaoVidro, Marcar, Nota, Rotulo, Vidro } from '../src/ui';

const TODAS: ReadonlyArray<Permission> = PERMISSIONS.map((p) => p.id);

interface Resposta {
  readonly ok: boolean;
  readonly problem: string | null;
}

function Permissoes({ valor, mudar }: Readonly<{ valor: ReadonlyArray<Permission>; mudar: (novo: Array<Permission>) => void }>): React.JSX.Element {
  return (
    <View style={{ gap: 4 }}>
      <Rotulo>O que a pessoa pode ver</Rotulo>
      {PERMISSIONS.map((p) => (
        <Marcar
          key={p.id}
          marcado={valor.includes(p.id)}
          rotulo={p.name}
          onPress={() => mudar(valor.includes(p.id) ? valor.filter((v) => v !== p.id) : [...valor, p.id])}
        />
      ))}
    </View>
  );
}

function Inicial({ nome, fundo }: Readonly<{ nome: string; fundo: string }>): React.JSX.Element {
  return (
    <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: fundo, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: cor.tinta, fontWeight: '700', fontSize: 16 }}>{nome.trim().charAt(0).toUpperCase()}</Text>
    </View>
  );
}

export default function Compartilhar(): React.JSX.Element {
  return (
    <Tela voltar="Conta compartilhada">
      <Conteudo />
    </Tela>
  );
}

function Conteudo(): React.JSX.Element {
  const app = useApp();
  const queryClient = useQueryClient();
  const [prumoId, setPrumoId] = useState('');
  const [problema, setProblema] = useState('');
  const [enviado, setEnviado] = useState(false);
  const [copiado, setCopiado] = useState(false);

  async function convidar(): Promise<void> {
    setProblema('');
    const r = await acao<Resposta>('compartilhar-pedir', { prumoId, offerReciprocal: false }).catch(() => null);
    if (r?.ok === true) {
      setEnviado(true);
      setPrumoId('');
      await queryClient.invalidateQueries();
    } else {
      setProblema(r?.problem ?? 'Não deu para enviar agora.');
    }
  }

  return (
    <>
      <Text style={{ color: cor.claro, fontSize: 14, lineHeight: 20, paddingHorizontal: 4 }}>
        Quem aprova passa a mostrar saldos, cartões, gastos ou investimentos para a outra pessoa. É de mão única: para os dois se verem, cada um aprova o
        pedido do outro. Ninguém movimenta dinheiro de ninguém.
      </Text>
      {app.sharing.requestsToMe.map((r) => (
        <Pedido key={r.id} pedido={r} />
      ))}
      {app.sharing.outgoing.map((g) => (
        <QuemMeVe key={g.id} acesso={g} />
      ))}
      {app.sharing.incoming.map((g) => (
        <QuemEuVejo key={g.id} acesso={g} />
      ))}
      <Vidro style={{ gap: 12 }}>
        <Rotulo>Seu ID Prumo</Rotulo>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: cor.branco, fontSize: 20, fontWeight: '600', fontFamily: 'display', letterSpacing: 1 }}>{app.me.profile.prumo_id}</Text>
          <Pressable
            onPress={() => void Clipboard.setStringAsync(app.me.profile.prumo_id).then(() => setCopiado(true))}
            style={{ backgroundColor: cor.lima, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}
          >
            <Text style={{ color: cor.tinta, fontSize: 12, fontWeight: '600' }}>{copiado ? 'Copiado' : 'Copiar'}</Text>
          </Pressable>
        </View>
        <Nota>Passe este ID para quem vai pedir para ver seus dados. Seu CPF, e-mail e celular nunca aparecem.</Nota>
      </Vidro>
      <Vidro style={{ gap: 12 }}>
        <Text style={{ color: cor.branco, fontSize: 14, fontWeight: '600' }}>Pedir para ver os dados de alguém</Text>
        <TextInput
          value={prumoId}
          onChangeText={(t) => {
            setPrumoId(t.toUpperCase());
            setEnviado(false);
          }}
          placeholder="PRM-XXXX-XXXX"
          placeholderTextColor={cor.suave}
          autoCapitalize="characters"
          autoCorrect={false}
          style={{
            height: 48,
            borderRadius: raio.campo,
            borderWidth: 1,
            borderColor: cor.campoBorda,
            backgroundColor: cor.campo,
            paddingHorizontal: 16,
            color: cor.branco,
            fontSize: 16,
            fontFamily: 'SpaceGrotesk_500Medium',
            letterSpacing: 1,
          }}
        />
        {problema === '' ? null : <Text style={{ color: cor.coral, fontSize: 13 }}>{problema}</Text>}
        {enviado ? <Text style={{ color: cor.lima, fontSize: 14 }}>Pedido enviado. A pessoa precisa aprovar.</Text> : null}
        <Botao titulo="Enviar pedido" desativado={prumoId.trim() === ''} onPress={() => void convidar()} />
        {app.sharing.myRequests.length > 0 ? (
          <Rotulo>
            {app.sharing.myRequests.length} {app.sharing.myRequests.length === 1 ? 'pedido esperando resposta' : 'pedidos esperando resposta'}
          </Rotulo>
        ) : null}
        <Nota>A pessoa recebe o pedido e escolhe o que mostrar. Qualquer um dos dois pode encerrar quando quiser.</Nota>
      </Vidro>
    </>
  );
}

function Pedido({ pedido }: Readonly<{ pedido: ShareRequestRow }>): React.JSX.Element {
  const app = useApp();
  const queryClient = useQueryClient();
  const [permissoes, setPermissoes] = useState<Array<Permission>>([...TODAS]);
  const [ocupado, setOcupado] = useState(false);
  const nome = personName(app.sharing.people, pedido.requester_id);
  const id = app.sharing.people.find((p) => p.userId === pedido.requester_id)?.prumoId ?? '';

  async function decidir(aprovar: boolean, bloquear: boolean): Promise<void> {
    setOcupado(true);
    await acao<Resposta>('compartilhar-decidir', { requestId: pedido.id, approve: aprovar, permissions: permissoes, excludedItemIds: [], block: bloquear }).catch(
      () => null,
    );
    await queryClient.invalidateQueries();
    setOcupado(false);
  }

  return (
    <Vidro style={{ gap: 12, borderColor: 'rgba(200,245,60,0.6)' }}>
      <Rotulo>Pedido recebido</Rotulo>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Inicial nome={nome} fundo={cor.coral} />
        <View>
          <Text style={{ color: cor.branco, fontSize: 14, fontWeight: '600' }}>{nome} quer ver seus dados</Text>
          <Rotulo>{id}</Rotulo>
        </View>
      </View>
      <Permissoes valor={permissoes} mudar={setPermissoes} />
      <Nota>Ao aprovar, só {nome} passa a ver o que você marcou. Você não passa a ver os dados dessa pessoa.</Nota>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <BotaoVidro titulo="Recusar" desativado={ocupado} onPress={() => void decidir(false, false)} />
        <View style={{ flex: 1 }}>
          <Botao titulo="Aprovar" desativado={ocupado || permissoes.length === 0} onPress={() => void decidir(true, false)} />
        </View>
      </View>
      <Pressable disabled={ocupado} onPress={() => void decidir(false, true)}>
        <Text style={{ color: cor.coral, fontSize: 12 }}>Recusar e bloquear</Text>
      </Pressable>
    </Vidro>
  );
}

function QuemMeVe({ acesso }: Readonly<{ acesso: ShareGrantRow }>): React.JSX.Element {
  const app = useApp();
  const queryClient = useQueryClient();
  const [permissoes, setPermissoes] = useState<Array<Permission>>(TODAS.filter((p) => acesso.permissions.includes(p)));
  const nome = personName(app.sharing.people, acesso.reader_id);
  return (
    <Vidro style={{ gap: 12 }}>
      <Text style={{ color: cor.branco, fontSize: 14, fontWeight: '600' }}>{nome} vê seus dados</Text>
      <Permissoes valor={permissoes} mudar={setPermissoes} />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <BotaoVidro
          titulo="Encerrar"
          onPress={() => void acao('compartilhar-encerrar', { grantId: acesso.id }).finally(() => void queryClient.invalidateQueries())}
        />
        <View style={{ flex: 1 }}>
          <Botao
            titulo="Salvar"
            onPress={() =>
              void acao('compartilhar-permissoes', { grantId: acesso.id, permissions: permissoes, excludedItemIds: acesso.excluded_item_ids }).finally(
                () => void queryClient.invalidateQueries(),
              )
            }
          />
        </View>
      </View>
    </Vidro>
  );
}

function QuemEuVejo({ acesso }: Readonly<{ acesso: ShareGrantRow }>): React.JSX.Element {
  const app = useApp();
  const queryClient = useQueryClient();
  const nome = personName(app.sharing.people, acesso.owner_id);
  const nomes = PERMISSIONS.filter((p) => acesso.permissions.includes(p.id)).map((p) => p.name);
  return (
    <Vidro style={{ gap: 12 }}>
      <Text style={{ color: cor.branco, fontSize: 14, fontWeight: '600' }}>Você vê os dados de {nome}</Text>
      <Rotulo>{nomes.join(' · ')}</Rotulo>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <BotaoVidro
          titulo="Encerrar"
          onPress={() => void acao('compartilhar-encerrar', { grantId: acesso.id }).finally(() => void queryClient.invalidateQueries())}
        />
        <View style={{ flex: 1 }}>
          <Botao
            titulo="Ver visão Nós"
            onPress={() => {
              setScope({ kind: 'together' });
              router.navigate('/inicio');
            }}
          />
        </View>
      </View>
    </Vidro>
  );
}
