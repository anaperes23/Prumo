// Saídas nativa: fluxo de caixa do mês, saídas por tipo e gastos por categoria.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../src/texto';

import type { GroupTotal, OutflowGroupId } from '../../../src/lib/core/flows';
import { addMonths } from '../../../src/lib/core/dates';
import { formatCents } from '../../../src/lib/core/money';
import { useApp } from '../../../src/lib/data/app-context';
import type { OutflowItem } from '../../../src/lib/data/views';
import { currentMonth, monthName, monthYear, shortDate, useMonthFlows, useOpeningBalance } from '../../../src/lib/data/views';
import { COR_SAIDA } from '../../src/cores-fluxo';
import { site, Tela } from '../../src/tela';
import { cor } from '../../src/theme';
import { corDaFatia, Dinheiro, Linha, Nota, Rotulo, separador, Titulo, Vazio, Vidro } from '../../src/ui';

const MESES_ATRAS = 12;

export default function Saidas(): React.JSX.Element {
  const agora = currentMonth();
  const [mes, setMes] = useState(agora);
  const meses = Array.from({ length: MESES_ATRAS }, (_, i) => addMonths(agora, -i));
  return (
    <Tela topo>
      <Titulo>Saídas</Titulo>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {meses.map((m) => (
          <Pressable
            key={m}
            onPress={() => {
              setMes(m);
            }}
            style={[estilos.mes, m === mes ? estilos.mesAtivo : null]}
          >
            <Text style={[estilos.mesTexto, m === mes ? { color: cor.tinta, fontWeight: '700' } : null]}>{monthYear(m)}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Conteudo mes={mes} />
    </Tela>
  );
}

function Conteudo({ mes }: Readonly<{ mes: string }>): React.JSX.Element {
  const app = useApp();
  const fluxos = useMonthFlows(mes);
  const abertura = useOpeningBalance(mes);
  const final = Math.max(0, abertura) + fluxos.inCents - fluxos.outCents;
  const maior = fluxos.monthCategories[0]?.cents ?? 1;
  const dinheiro = (cents: number): string => (app.hidden ? 'R$ •••' : formatCents(cents));

  return (
    <>
      <Vidro>
        <Rotulo style={estilos.sobretitulo}>FLUXO DE CAIXA · {monthName(mes).toUpperCase()}</Rotulo>
        <View style={estilos.grade}>
          <Numero rotulo="Já estava em conta" valor={dinheiro(Math.max(0, abertura))} tom={cor.lilas} />
          <Numero rotulo="Entrou (Pix, salário…)" valor={dinheiro(fluxos.inCents)} tom={cor.lima} />
          <Numero rotulo="Saiu" valor={dinheiro(fluxos.outCents)} tom={cor.coral} />
          <Numero rotulo={final >= 0 ? 'Ficou em conta' : 'Faltou'} valor={dinheiro(Math.abs(final))} tom={final >= 0 ? cor.branco : cor.coral} />
        </View>
        {fluxos.inCents === 0 && fluxos.outCents === 0 ? (
          <Nota>Ainda não há entradas nem saídas neste mês.</Nota>
        ) : (
          <Barras entrou={fluxos.inCents} saiu={fluxos.outCents} />
        )}
      </Vidro>

      <Vidro>
        <Rotulo>Por tipo de saída</Rotulo>
        {fluxos.outflows.length === 0 ? <Nota>Nenhuma saída neste mês.</Nota> : null}
        {fluxos.outflows.map((grupo) => (
          <GrupoDeSaida
            key={grupo.id}
            grupo={grupo}
            itens={fluxos.outflowItems.filter((item) => item.group === grupo.id)}
            escondido={app.hidden}
          />
        ))}
        <Nota>
          Dinheiro que saiu das suas contas correntes, inclusive o pagamento das faturas. As compras no cartão estão em
          Cartões e entram aqui quando a fatura é paga. Transferências entre suas contas ficam fora.
        </Nota>
      </Vidro>

      {fluxos.monthCategories.length === 0 ? (
        <Vazio titulo="Sem gastos do mês" texto="Quando houver compras ou débitos, eles aparecem aqui por categoria." />
      ) : (
        <View style={{ gap: 8 }}>
          <Text style={estilos.secao}>Gastos do mês por categoria</Text>
          <Nota>
            Compras no cartão (no dia da compra) e débitos da conta. Pagamento de fatura, transferências e aportes não entram,
            para nada contar duas vezes.
          </Nota>
          {fluxos.monthCategories.map((categoria, i) => (
            <Vidro
              key={categoria.id}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
              onPress={() => {
                router.push({ pathname: '/categoria', params: { id: categoria.id, mes } });
              }}
            >
              <View style={[estilos.bolinha, { backgroundColor: corDaFatia(i) }]} />
              <View style={{ flex: 1, gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={estilos.nome}>{categoria.name}</Text>
                  <Dinheiro cents={categoria.cents} escondido={app.hidden} style={{ fontSize: 14 }} />
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={estilos.trilho}>
                    <View style={{ height: 4, borderRadius: 2, width: `${String((categoria.cents / maior) * 100)}%`, backgroundColor: corDaFatia(i) }} />
                  </View>
                  <Text style={estilos.pct}>{Math.round(categoria.share * 100)}%</Text>
                </View>
              </View>
              <Text style={{ color: cor.suave }}>›</Text>
            </Vidro>
          ))}
          <Pressable
            onPress={() => {
              router.push(site('/conversa'));
            }}
          >
            <Text style={{ color: cor.lima, fontWeight: '600', fontSize: 14, paddingHorizontal: 4 }}>
              Mudar a categoria de uma compra com o agente
            </Text>
          </Pressable>
        </View>
      )}
    </>
  );
}

function Numero({ rotulo, valor, tom }: Readonly<{ rotulo: string; valor: string; tom: string }>): React.JSX.Element {
  return (
    <View style={{ width: '48%', gap: 2 }}>
      <Rotulo>{rotulo}</Rotulo>
      <Text numberOfLines={1} style={{ color: tom, fontSize: 15, fontWeight: '600' }}>
        {valor}
      </Text>
    </View>
  );
}

// Entrou × saiu do mês em duas barras (o diagrama de fluxo do site fica para depois).
function Barras({ entrou, saiu }: Readonly<{ entrou: number; saiu: number }>): React.JSX.Element {
  const topo = Math.max(entrou, saiu, 1);
  return (
    <View style={{ gap: 6 }}>
      <View style={estilos.trilhoGrande}>
        <View style={{ height: 10, borderRadius: 5, width: `${String((entrou / topo) * 100)}%`, backgroundColor: cor.lima }} />
      </View>
      <View style={estilos.trilhoGrande}>
        <View style={{ height: 10, borderRadius: 5, width: `${String((saiu / topo) * 100)}%`, backgroundColor: cor.coral }} />
      </View>
    </View>
  );
}

// Tipo de saída que abre no toque e mostra o que está somado nele, agrupado pelo rótulo.
function GrupoDeSaida({
  grupo,
  itens,
  escondido,
}: Readonly<{ grupo: GroupTotal<OutflowGroupId>; itens: ReadonlyArray<OutflowItem>; escondido: boolean }>): React.JSX.Element {
  const [aberto, setAberto] = useState(false);
  const rotulos = Array.from(new Set(itens.map((item) => item.child)));
  return (
    <View style={separador}>
      <Pressable
        onPress={() => {
          setAberto(!aberto);
        }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 }}
      >
        <View style={[estilos.bolinha, { width: 12, height: 12, borderRadius: 6, backgroundColor: COR_SAIDA[grupo.id] }]} />
        <View style={{ flex: 1 }}>
          <Text style={estilos.nome}>{grupo.name}</Text>
          <Rotulo>{grupo.note}</Rotulo>
        </View>
        <Text style={estilos.pct}>{Math.round(grupo.share * 100)}%</Text>
        <Dinheiro cents={grupo.cents} escondido={escondido} style={{ fontSize: 15, fontWeight: '600' }} />
        <Text style={{ color: cor.suave, transform: [{ rotate: aberto ? '180deg' : '0deg' }] }}>⌄</Text>
      </Pressable>
      {aberto ? (
        <View style={{ gap: 12, paddingBottom: 12, paddingLeft: 22 }}>
          {rotulos.map((rotulo) => {
            const parte = itens.filter((item) => item.child === rotulo);
            return (
              <View key={rotulo} style={{ gap: 6 }}>
                {rotulos.length > 1 ? (
                  <Linha cor="transparent" nome={rotulo} valor={escondido ? '•••' : formatCents(parte.reduce((s, i) => s + i.cents, 0))} />
                ) : null}
                {parte.map((item) => (
                  <View key={item.tx.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={{ color: cor.branco, fontSize: 14 }}>
                        {item.tx.merchant_name ?? item.tx.description}
                      </Text>
                      <Rotulo>{shortDate(item.tx.local_date)}</Rotulo>
                    </View>
                    <Dinheiro cents={item.cents} escondido={escondido} style={{ fontSize: 14 }} />
                  </View>
                ))}
              </View>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  mes: { height: 36, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: cor.vidroBorda, justifyContent: 'center' },
  mesAtivo: { backgroundColor: cor.lima, borderColor: cor.lima },
  mesTexto: { color: cor.claro, fontSize: 13 },
  sobretitulo: { fontSize: 11, fontWeight: '600', letterSpacing: 1 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, justifyContent: 'space-between' },
  secao: { color: cor.branco, fontSize: 15, fontWeight: '600', paddingHorizontal: 4 },
  bolinha: { width: 10, height: 10, borderRadius: 5 },
  nome: { color: cor.branco, fontSize: 15, fontWeight: '500' },
  pct: { color: cor.suave, fontSize: 12, minWidth: 32, textAlign: 'right' },
  trilho: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.1)' },
  trilhoGrande: { height: 10, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.08)' },
});
