// Início nativo: saldo, entradas, saídas, faturas e investimentos (mesmos números do site).
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Suspense, useState } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { InflowGroupId, OutflowGroupId } from '../../../src/lib/core/flows';
import { todayInSaoPaulo } from '../../../src/lib/core/dates';
import { formatCents, formatRatio, formatSignedCents } from '../../../src/lib/core/money';
import { AppProvider, firstName, personName, useApp } from '../../../src/lib/data/app-context';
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
import { useSessao } from '../../src/sessao';
import { cor } from '../../src/theme';
import { Dinheiro, LogoBanco, Rosca, Rotulo, Vidro } from '../../src/ui';

const COR_SAIDA: Readonly<Record<OutflowGroupId, string>> = {
  mes: cor.lima,
  faturas: cor.azul,
  emprestimos: cor.cat5,
  encargos: cor.branco,
  aportes: cor.lavanda,
  transferencias: cor.lilas,
};

const COR_ENTRADA: Readonly<Record<InflowGroupId, string>> = {
  salario: cor.lima,
  pix: cor.azul,
  rendimentos: cor.branco,
  reembolsos: cor.cat5,
  outras: cor.lavanda,
};

function site(caminho: string): Href {
  return { pathname: '/site', params: { caminho } };
}

function curto(cents: number, escondido: boolean): string {
  if (escondido) {
    return '•••';
  }
  return formatCents(cents).replace('R$ ', '').replace(/,00$/u, '');
}

function Carregando(): React.JSX.Element {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 80 }}>
      <ActivityIndicator color={cor.lima} />
    </View>
  );
}

export default function Inicio(): React.JSX.Element {
  const { sessao } = useSessao();
  const queryClient = useQueryClient();
  const [atualizando, setAtualizando] = useState(false);
  if (sessao === null) {
    return <Carregando />;
  }
  return (
    <SafeAreaView style={estilos.tela} edges={['top']}>
      <ScrollView
        contentContainerStyle={estilos.conteudo}
        refreshControl={
          <RefreshControl
            tintColor={cor.lima}
            refreshing={atualizando}
            onRefresh={() => {
              setAtualizando(true);
              void queryClient.invalidateQueries().finally(() => {
                setAtualizando(false);
              });
            }}
          />
        }
      >
        <AppProvider userId={sessao.user.id}>
          <Suspense fallback={<Carregando />}>
            <Painel />
          </Suspense>
        </AppProvider>
      </ScrollView>
    </SafeAreaView>
  );
}

function Linha({ cor: bolinha, nome, valor }: Readonly<{ cor: string; nome: string; valor: ReactNode }>): React.JSX.Element {
  return (
    <View style={estilos.linha}>
      <View style={[estilos.bolinha, { backgroundColor: bolinha }]} />
      <Text numberOfLines={1} style={estilos.linhaNome}>
        {nome}
      </Text>
      <Text style={estilos.linhaValor}>{valor}</Text>
    </View>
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
  const proximo =
    cartoes
      .flatMap((cartao) => [cartao.due, cartao.openDue])
      .filter((data): data is string => data !== null && data >= hoje)
      .toSorted()[0] ?? null;
  const rotuloMes = monthName(mes).slice(0, 3);
  const esc = app.hidden;

  return (
    <View style={{ gap: 12 }}>
      <View style={{ paddingHorizontal: 4, paddingBottom: 4 }}>
        <Text style={estilos.saudacao}>{saudacao}</Text>
        <Text style={estilos.atualizado}>{updatedLabel(saldos.lastUpdate)}</Text>
      </View>

      {semBancos ? (
        <Vidro onPress={() => router.navigate('/contas')}>
          <Text style={estilos.vazioTitulo}>Nenhum banco conectado</Text>
          <Text style={estilos.vazioTexto}>
            Conecte um banco pelo Open Finance para ver saldos, cartões, entradas, saídas e investimentos.
          </Text>
          <Text style={{ color: cor.lima, fontWeight: '600' }}>Conectar banco</Text>
        </Vidro>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <View style={{ flex: 1, gap: 12 }}>
          <Vidro onPress={() => router.navigate('/contas')}>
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

          <Vidro onPress={() => router.navigate(site('/atividades?filtro=entrada'))}>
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

        <Vidro style={{ flex: 1, alignItems: 'center' }} onPress={() => router.navigate('/gastos')}>
          <Rotulo style={{ alignSelf: 'flex-start' }}>Saídas · {rotuloMes}</Rotulo>
          <Rosca
            tamanho={120}
            partes={fluxos.outflows.map((grupo) => ({ key: grupo.id, cents: grupo.cents, color: COR_SAIDA[grupo.id] }))}
          >
            <Text style={{ color: cor.branco, fontSize: 13, fontWeight: '600' }}>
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
        <Vidro style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} onPress={() => router.navigate(site('/cartoes'))}>
          <View style={{ flex: 1, gap: 4 }}>
            <Rotulo>
              Total em faturas · {cartoes.length} {cartoes.length === 1 ? 'cartão' : 'cartões'}
            </Rotulo>
            <Dinheiro cents={faturas} escondido={esc} style={[estilos.valor, { fontSize: 19 }]} />
            {proximo === null ? null : <Rotulo>Próximo vencimento {shortDate(proximo)}</Rotulo>}
          </View>
          <View style={{ width: 160 }}>
            {cartoes.slice(0, 3).map((cartao, i) => (
              <View
                key={cartao.account.id}
                style={[
                  estilos.cartaozinho,
                  { backgroundColor: cartao.bank?.color ?? cor.violeta, marginTop: i === 0 ? 0 : -4 },
                ]}
              >
                <LogoBanco bank={cartao.bank} name={cartao.bankName} size="xs" />
                <Text numberOfLines={1} style={[estilos.cartaoTexto, { flex: 1, color: cartao.bank?.ink ?? cor.branco }]}>
                  {cartao.bankName}
                </Text>
                <Text style={[estilos.cartaoTexto, { color: cartao.bank?.ink ?? cor.branco }]}>
                  •••• {cartao.account.number_last4 ?? ''}
                </Text>
              </View>
            ))}
          </View>
        </Vidro>
      )}

      {carteira.investments.length === 0 ? null : (
        <Vidro onPress={() => router.navigate(site('/investimentos'))}>
          <Rotulo>Investimentos</Rotulo>
          <Dinheiro cents={carteira.totalCents} escondido={esc} style={[estilos.valor, { fontSize: 22 }]} />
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

      <Pressable style={estilos.julia} onPress={() => router.navigate(site('/conversa'))}>
        <Text style={{ color: cor.tinta, fontWeight: '700' }}>Converse com a Julia</Text>
      </Pressable>
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { flex: 1, backgroundColor: cor.tinta },
  conteudo: { padding: 16, paddingBottom: 32 },
  saudacao: { color: cor.branco, fontSize: 26, fontWeight: '600' },
  atualizado: { color: cor.claro, fontSize: 14, marginTop: 4 },
  valor: { color: cor.branco, fontSize: 17, fontWeight: '600' },
  barra: { flexDirection: 'row', height: 6, gap: 2 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bolinha: { width: 8, height: 8, borderRadius: 4 },
  linhaNome: { flex: 1, color: cor.claro, fontSize: 12 },
  linhaValor: { color: cor.branco, fontSize: 12, fontWeight: '600' },
  vazioTitulo: { color: cor.branco, fontSize: 16, fontWeight: '600' },
  vazioTexto: { color: cor.suave, fontSize: 13 },
  cartaozinho: {
    height: 26,
    borderRadius: 8,
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cartaoTexto: { fontSize: 10, fontWeight: '600' },
  julia: {
    marginTop: 4,
    height: 48,
    borderRadius: 999,
    backgroundColor: cor.lima,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
