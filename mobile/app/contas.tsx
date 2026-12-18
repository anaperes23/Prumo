// Contas nativa: saldo total, cada banco conectado e as ações (conectar, atualizar,
// reconectar, renovar e desconectar). O Pluggy Connect abre dentro do app.
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Text } from '../src/texto';

import type { AccountRow, ItemRow } from '../../src/integrations/supabase/types';
import { isAggregator } from '../../src/lib/core/banks';
import { todayInSaoPaulo } from '../../src/lib/core/dates';
import { accountKindName, consentWarningDays, itemHealth } from '../../src/lib/core/items';
import { useApp } from '../../src/lib/data/app-context';
import { itemBank, updatedLabel, useBalances } from '../../src/lib/data/views';
import { acao } from '../src/api';
import { useConectar } from '../src/conectar';
import { Tela } from '../src/tela';
import { cor, raio } from '../src/theme';
import { Botao, Dinheiro, LogoBanco, Rotulo, Vazio, Vidro } from '../src/ui';

export default function Contas(): React.JSX.Element {
  return (
    <Tela voltar="Contas">
      <Conteudo />
    </Tela>
  );
}

function Conteudo(): React.JSX.Element {
  const app = useApp();
  const saldos = useBalances();
  const conectar = useConectar();
  return (
    <>
      <Vidro style={{ gap: 4 }}>
        <Rotulo>Saldo em contas</Rotulo>
        <Dinheiro cents={saldos.totalCents} escondido={app.hidden} style={{ fontSize: 28, fontWeight: '600' }} />
        <Rotulo>
          {saldos.counted} {saldos.counted === 1 ? 'conta' : 'contas'} em {saldos.banks} {saldos.banks === 1 ? 'banco' : 'bancos'} ·{' '}
          {updatedLabel(saldos.lastUpdate).toLowerCase()}
        </Rotulo>
      </Vidro>
      {saldos.items.length === 0 ? (
        <Vazio titulo="Nenhum banco conectado" texto="Conecte pelo Open Finance. O Prumo só lê seus dados e nunca movimenta dinheiro." />
      ) : (
        saldos.items.map((item) => (
          <Banco
            key={item.id}
            item={item}
            contas={saldos.accounts.filter((conta) => conta.item_id === item.id)}
            meu={item.user_id === app.userId}
            escondido={app.hidden}
          />
        ))
      )}
      {conectar.problema === '' ? null : <Text style={{ color: cor.coral, fontSize: 13 }}>{conectar.problema}</Text>}
      <Botao titulo={conectar.ocupado ? 'Abrindo…' : '+ Conectar banco'} desativado={conectar.ocupado} onPress={() => conectar.abrir(null)} />
    </>
  );
}

function Banco({
  item,
  contas,
  meu,
  escondido,
}: Readonly<{ item: ItemRow; contas: ReadonlyArray<AccountRow>; meu: boolean; escondido: boolean }>): React.JSX.Element {
  const conectar = useConectar();
  const queryClient = useQueryClient();
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function atualizar(): Promise<void> {
    setOcupado(true);
    setAviso('');
    const r = await acao<{ ok: boolean }>('banco-atualizar', { itemId: item.id }).catch(() => null);
    setAviso(r?.ok === true ? 'Atualização pedida. Os dados chegam em alguns minutos.' : 'Este banco não deixou atualizar agora.');
    await queryClient.invalidateQueries();
    setOcupado(false);
  }

  function desconectar(): void {
    Alert.alert('Desconectar banco?', 'Os dados deste banco saem do Prumo. Você pode conectar de novo depois.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Desconectar',
        style: 'destructive',
        onPress: () => {
          setOcupado(true);
          void acao<{ ok: boolean }>('banco-desconectar', { itemId: item.id })
            .then((r) => setAviso(r.ok ? '' : 'Não deu para desconectar agora.'))
            .catch(() => setAviso('Não deu para desconectar agora.'))
            .finally(() => {
              setOcupado(false);
              void queryClient.invalidateQueries();
            });
        },
      },
    ]);
  }

  const saude = itemHealth({ status: item.status, identityMatch: item.identity_match, consentExpiresAt: item.consent_expires_at });
  const diasConsentimento = consentWarningDays(item.consent_expires_at, todayInSaoPaulo());
  const marca = itemBank(item, contas);
  const primeira = contas.find((c) => c.type === 'BANK')?.name ?? null;
  const nome = marca?.name ?? (isAggregator(item.connector_name) ? (primeira ?? 'Banco conectado') : (item.connector_name ?? 'Banco'));

  if (saude === 'blocked') {
    return (
      <Vidro style={{ borderColor: 'rgba(255,92,57,0.6)' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <LogoBanco bank={marca} name={nome} />
          <View>
            <Text style={{ color: cor.branco, fontWeight: '600' }}>{nome}</Text>
            <Text style={{ color: cor.coral, fontSize: 12 }}>Bloqueado · fora dos totais</Text>
          </View>
        </View>
        <Text style={{ color: cor.claro, fontSize: 12 }}>
          O CPF desta conta é diferente do seu. Para ver contas de outra pessoa, use a conta compartilhada.
        </Text>
        {meu ? <Acao texto="Desconectar" onPress={desconectar} /> : null}
      </Vidro>
    );
  }

  const correntes = contas.filter((c) => c.type === 'BANK');
  const cartoes = contas.filter((c) => c.type === 'CREDIT').length;
  const precisaReconectar = saude === 'reconnect' || saude === 'waiting';
  const status =
    saude === 'syncing'
      ? 'Atualizando agora…'
      : precisaReconectar
        ? 'Precisa reconectar'
        : saude === 'outdated'
          ? 'Desatualizado'
          : updatedLabel(item.last_updated_at);

  return (
    <Vidro style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <LogoBanco bank={marca} name={nome} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: cor.branco, fontWeight: '600' }}>{nome}</Text>
          <Text style={{ color: saude === 'ok' || saude === 'syncing' ? cor.suave : cor.coral, fontSize: 12 }}>{status}</Text>
        </View>
      </View>
      {correntes.map((conta) => (
        <View key={conta.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text style={{ color: cor.claro, fontSize: 14 }}>
            {accountKindName(conta.subtype)}
            {conta.number_last4 === null ? '' : ` ●●●● ${conta.number_last4}`}
          </Text>
          <Dinheiro cents={conta.balance_cents ?? 0} escondido={escondido} style={{ fontSize: 14 }} />
        </View>
      ))}
      {cartoes > 0 ? (
        <Pressable
          onPress={() => {
            router.navigate('/cartoes');
          }}
        >
          <Text style={{ color: cor.lima, fontSize: 12 }}>{cartoes} cartão(ões) · ver faturas</Text>
        </Pressable>
      ) : null}
      {diasConsentimento === null ? null : (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', backgroundColor: 'rgba(255,92,57,0.15)', borderRadius: raio.campo, paddingHorizontal: 12, paddingVertical: 8 }}>
          <Text style={{ color: cor.branco, fontSize: 12 }}>
            {diasConsentimento < 0 ? 'Consentimento vencido' : `Consentimento expira em ${String(diasConsentimento)} dias`}
          </Text>
          {meu ? <Acao texto="Renovar" onPress={() => conectar.abrir(item.id)} /> : null}
        </View>
      )}
      {aviso === '' ? null : <Text style={{ color: cor.claro, fontSize: 12 }}>{aviso}</Text>}
      {meu ? (
        <View style={{ flexDirection: 'row', gap: 20, opacity: ocupado ? 0.5 : 1 }}>
          {precisaReconectar ? (
            <Acao texto="Reconectar" onPress={() => conectar.abrir(item.id)} />
          ) : (
            <Acao texto="Atualizar" onPress={() => void atualizar()} />
          )}
          <Acao texto="Desconectar" onPress={desconectar} />
        </View>
      ) : null}
    </Vidro>
  );
}

function Acao({ texto, onPress }: Readonly<{ texto: string; onPress: () => void }>): React.JSX.Element {
  return (
    <Pressable onPress={onPress} hitSlop={8}>
      <Text style={{ color: cor.lima, fontSize: 12, fontWeight: '600' }}>{texto}</Text>
    </Pressable>
  );
}
