// Início nativo: saldo, entradas, saídas, faturas e investimentos (mesmos números do site).
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../src/texto';

import { todayInSaoPaulo } from '../../../src/lib/core/dates';
import { formatCents, formatRatio, formatSignedCents } from '../../../src/lib/core/money';
import { firstName, personName, useApp } from '../../../src/lib/data/app-context';
import {
  currentMonth,
  monthName,
  shortDate,
  updatedLabel,
  useBalances,
  useCards,
  useMonthFlows,
  usePortfolio,
} from '../../../src/lib/data/views';
import { COR_ENTRADA, COR_SAIDA } from '../../src/cores-fluxo';
import { Tela } from '../../src/tela';
import { cor } from '../../src/theme';
import { Carteira } from '../../src/carteira';
import { useSincronizando } from '../../src/sincronizar';
import { Dinheiro, Linha, LogoBanco, Rosca, Rotulo, Vidro } from '../../src/ui';

function curto(cents: number, escondido: boolean): string {
  if (escondido) {
    return '•••';
  }
  return formatCents(cents).replace('R$ ', '').replace(/,00$/u, '');
}

export default function Inicio(): React.JSX.Element {
  return (
    <Tela topo olho>
      <Painel />
    </Tela>
  );
}

function Painel(): React.JSX.Element {
  const app = useApp();
  const saldos = useBalances();
  const mes = currentMonth();
  const fluxos = useMonthFlows(mes);
  const cartoes = useCards();
  const carteira = usePortfolio();
  const dia = carteira.change('1D');
  const saudacao =
    app.scope.kind === 'user'
      ? `Visão de ${firstName(personName(app.sharing.people, app.scope.userId))}`
      : app.scope.kind === 'together'
        ? 'Visão de vocês dois'
        : `Olá, ${firstName(app.me.profile.display_name)}`;
  const semBancos = saldos.items.length === 0;
  const faturas = cartoes.reduce((soma, cartao) => soma + Math.max(0, cartao.billCents), 0);
  const hoje = todayInSaoPaulo();
  // Próximo vencimento entre os cartões e de qual banco ele é.
  const vencimentos = cartoes
    .flatMap((cartao) => [cartao.due, cartao.openDue].flatMap((data) => (data !== null && data >= hoje ? [{ data, banco: cartao.bank?.name ?? cartao.bankName }] : [])))
    .toSorted((a, b) => a.data.localeCompare(b.data));
  const proximo = vencimentos[0]?.data ?? null;
  const bancosDoProximo = Array.from(new Set(vencimentos.filter((v) => v.data === proximo).map((v) => v.banco))).join(', ');
  const rotuloMes = monthName(mes).slice(0, 3);
  const esc = app.hidden;
  const atualizando = useSincronizando();

  return (
    <View style={{ gap: 14 }}>
      <View style={{ paddingHorizontal: 4, paddingBottom: 4 }}>
        <Text style={estilos.saudacao}>{saudacao}</Text>
        <Text style={estilos.atualizado}>{atualizando ? 'Atualizando com o Open Finance…' : updatedLabel(saldos.lastUpdate)}</Text>
      </View>

      {semBancos ? (
        <Vidro style={quadro} onPress={() => router.push('/contas')}>
          <Text style={estilos.vazioTitulo}>Nenhum banco conectado</Text>
          <Text style={estilos.vazioTexto}>
            Conecte um banco pelo Open Finance para ver saldos, cartões, entradas, saídas e investimentos.
          </Text>
          <Text style={{ color: cor.lima, fontWeight: '600' }}>Conectar banco</Text>
        </Vidro>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'stretch' }}>
        <View style={{ flex: 1, gap: 12 }}>
          <Vidro style={quadro} onPress={() => router.push('/contas')}>
            {saldos.bankBrands.length === 0 ? null : (
              <View style={{ flexDirection: 'row' }}>
                {saldos.bankBrands.slice(0, 5).map((marca, i) => (
                  <View key={marca.id} style={{ marginLeft: i === 0 ? 0 : -8 }}>
                    <LogoBanco bank={marca} name={marca.name} size="xs" ring />
                  </View>
                ))}
              </View>
            )}
            <Rotulo>Saldo em contas</Rotulo>
            <Dinheiro cents={saldos.totalCents} escondido={esc} style={estilos.valor} />
            <Rotulo>
              {saldos.counted} {saldos.counted === 1 ? 'conta conectada' : 'contas conectadas'}
            </Rotulo>
          </Vidro>

          <Vidro style={quadro} onPress={() => router.push({ pathname: '/atividades', params: { filtro: 'entrada' } })}>
            <Rotulo>Entradas · {rotuloMes}</Rotulo>
            <Text style={[estilos.valor, { color: cor.lima }]}>
              {esc ? 'R$ •••' : `+${formatCents(fluxos.inCents)}`}
            </Text>
            <View style={estilos.barra}>
              {fluxos.inflows.map((grupo) => (
                <View key={grupo.id} style={{ flex: grupo.cents, backgroundColor: COR_ENTRADA[grupo.id], borderRadius: 2 }} />
              ))}
              {fluxos.inflows.length === 0 ? <View style={{ flex: 1, backgroundColor: cor.vazio, borderRadius: 2 }} /> : null}
            </View>
            {fluxos.inflows.map((grupo) => (
              <Linha key={grupo.id} cor={COR_ENTRADA[grupo.id]} nome={grupo.name} valor={curto(grupo.cents, esc)} />
            ))}
          </Vidro>
        </View>

        <Vidro style={[quadro, { flex: 1, alignItems: 'center' }]} onPress={() => router.navigate('/gastos')}>
          <Rotulo style={{ alignSelf: 'flex-start' }}>Saídas · {rotuloMes}</Rotulo>
          <Rosca
            tamanho={140}
            partes={fluxos.outflows.map((grupo) => ({ key: grupo.id, cents: grupo.cents, color: COR_SAIDA[grupo.id] }))}
          >
            <Text style={{ color: cor.branco, fontSize: 15, fontWeight: '600' }}>
              {esc ? 'R$ •••' : formatCents(fluxos.outCents)}
            </Text>
          </Rosca>
          <View style={{ alignSelf: 'stretch', gap: 6 }}>
            {fluxos.outflows.map((grupo) => (
              <Linha key={grupo.id} cor={COR_SAIDA[grupo.id]} nome={grupo.name} valor={`${String(Math.round(grupo.share * 100))}%`} />
            ))}
            {fluxos.outflows.length === 0 ? <Text style={estilos.vazioTexto}>Nenhuma saída ainda.</Text> : null}
          </View>
        </Vidro>
      </View>

      {cartoes.length === 0 ? null : (
        <Pressable onPress={() => router.navigate('/cartoes')} style={({ pressed }) => (pressed ? { opacity: 0.8 } : null)}>
          <Carteira
            cartoes={cartoes.map((cartao) => ({
              id: cartao.account.id,
              banco: cartao.bank,
              nome: cartao.bankName,
              final: cartao.account.number_last4,
            }))}
          >
            <Rotulo style={{ fontSize: 13 }}>
              Total em faturas · {cartoes.length} {cartoes.length === 1 ? 'cartão' : 'cartões'}
            </Rotulo>
            <Dinheiro cents={faturas} escondido={esc} style={[estilos.valor, { fontSize: 21 }]} />
            {proximo === null ? null : <Rotulo style={{ fontSize: 13 }}>Próximo vencimento {shortDate(proximo)} · {bancosDoProximo}</Rotulo>}
          </Carteira>
        </Pressable>
      )}

      {carteira.investments.length === 0 ? null : (
        <Vidro style={quadro} onPress={() => router.navigate('/investimentos')}>
          <Rotulo>Investimentos</Rotulo>
          <Dinheiro cents={carteira.totalCents} escondido={esc} style={[estilos.valor, { fontSize: 26 }]} />
          {dia.deltaCents === null ? (
            <Text style={estilos.vazioTexto}>A variação aparece a partir de amanhã.</Text>
          ) : (
            <Text style={{ fontSize: 13 }}>
              <Text style={{ color: dia.deltaCents >= 0 ? cor.lima : cor.coral }}>
                {dia.deltaCents >= 0 ? '↑' : '↓'} {esc ? '•••' : formatSignedCents(dia.deltaCents)}
                {dia.ratio === null ? '' : ` (${formatRatio(dia.ratio)})`}
              </Text>
              <Text style={{ color: cor.suave }}> desde ontem</Text>
            </Text>
          )}
        </Vidro>
      )}

    </View>
  );
}

// Quadros do Início um pouco maiores que os das outras telas.
const quadro = { padding: 18, gap: 10 } as const;

const estilos = StyleSheet.create({
  saudacao: { color: cor.branco, fontSize: 26, fontWeight: '600', fontFamily: 'display' },
  atualizado: { color: cor.claro, fontSize: 14, marginTop: 4 },
  valor: { color: cor.branco, fontSize: 20, fontWeight: '600' },
  barra: { flexDirection: 'row', height: 6, gap: 2 },
  vazioTitulo: { color: cor.branco, fontSize: 16, fontWeight: '600' },
  vazioTexto: { color: cor.suave, fontSize: 13 },
});
