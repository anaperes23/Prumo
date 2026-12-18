// Contas nativa: saldo total e cada banco conectado. Conectar, atualizar e desconectar
// ainda acontecem na tela do site (o Pluggy Connect roda lá).
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Text } from '../../src/texto';

import type { AccountRow, ItemRow } from '../../../src/integrations/supabase/types';
import { isAggregator } from '../../../src/lib/core/banks';
import { todayInSaoPaulo } from '../../../src/lib/core/dates';
import { accountKindName, consentWarningDays, itemHealth } from '../../../src/lib/core/items';
import { useApp } from '../../../src/lib/data/app-context';
import { itemBank, updatedLabel, useBalances } from '../../../src/lib/data/views';
import { site, Tela } from '../../src/tela';
import { cor, raio } from '../../src/theme';
import { Botao, Dinheiro, LogoBanco, Rotulo, Titulo, Vazio, Vidro } from '../../src/ui';

export default function Contas(): React.JSX.Element {
  return (
    <Tela topo>
      <Conteudo />
    </Tela>
  );
}

function gerenciar(): void {
  router.push(site('/contas'));
}

function Conteudo(): React.JSX.Element {
  const app = useApp();
  const saldos = useBalances();
  return (
    <>
      <Titulo>Saldo em contas</Titulo>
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
      <Botao titulo="+ Conectar banco" onPress={gerenciar} />
    </>
  );
}

function Banco({
  item,
  contas,
  meu,
  escondido,
}: Readonly<{ item: ItemRow; contas: ReadonlyArray<AccountRow>; meu: boolean; escondido: boolean }>): React.JSX.Element {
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
        {meu ? <Acao texto="Gerenciar este banco" onPress={gerenciar} /> : null}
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
          {meu ? <Acao texto="Renovar" onPress={gerenciar} /> : null}
        </View>
      )}
      {meu ? <Acao texto={precisaReconectar ? 'Reconectar' : 'Atualizar ou desconectar'} onPress={gerenciar} /> : null}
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
