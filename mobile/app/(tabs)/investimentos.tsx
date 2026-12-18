// Investimentos nativo: valor investido, variação por período, evolução × CDI e carteira por categoria.
import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '../../src/texto';
import Svg, { Polygon, Polyline } from 'react-native-svg';

import { addDays, todayInSaoPaulo } from '../../../src/lib/core/dates';
import type { DailyPoint, DailyResult, InvestmentCategoryId, Period } from '../../../src/lib/core/investments';
import { cdiAccumulated, describeRate, investmentSubtypeName } from '../../../src/lib/core/investments';
import { formatRatio, formatSignedCents } from '../../../src/lib/core/money';
import { useApp } from '../../../src/lib/data/app-context';
import { cdiOptions } from '../../../src/lib/data/queries';
import { groupInvestments, shortDate, usePortfolio } from '../../../src/lib/data/views';
import { Tela } from '../../src/tela';
import { cor } from '../../src/theme';
import { corDaFatia, Dinheiro, Linha, Nota, Rosca, Rotulo, separador, Vazio, Vidro } from '../../src/ui';

const PERIODOS: ReadonlyArray<{ readonly id: Period; readonly rotulo: string }> = [
  { id: '1D', rotulo: 'desde ontem' },
  { id: '1M', rotulo: 'no último mês' },
  { id: '6M', rotulo: 'nos últimos 6 meses' },
  { id: '12M', rotulo: 'nos últimos 12 meses' },
];

export default function Investimentos(): React.JSX.Element {
  return (
    <Tela topo>
      <Conteudo />
    </Tela>
  );
}

function Conteudo(): React.JSX.Element {
  const app = useApp();
  const carteira = usePortfolio();
  const [periodo, setPeriodo] = useState<Period>('1D');
  const [aberta, setAberta] = useState<InvestmentCategoryId | null>(null);
  const variacao = carteira.change(periodo);
  const rotulo = PERIODOS.find((p) => p.id === periodo)?.rotulo ?? '';
  const hoje = todayInSaoPaulo();
  const { data: cdi } = useSuspenseQuery(cdiOptions(variacao.fromDate ?? hoje));
  const cdiPeriodo =
    variacao.fromDate === null
      ? null
      : cdiAccumulated(
          cdi.map((row) => ({ date: row.date, ratePercent: row.rate_percent })),
          variacao.fromDate,
          hoje,
        );
  const grafico = carteira.points.slice(-60);
  const taxas = new Map(cdi.map((row) => [row.date, row.rate_percent]));
  let crescimento = 1;
  const serieCdi = grafico.map((ponto, i) => {
    if (i > 0) {
      crescimento *= 1 + (taxas.get(ponto.date) ?? 0) / 100;
    }
    return (grafico[0]?.grossCents ?? 0) * crescimento;
  });
  const grupos = groupInvestments(carteira.investments);
  const escolhido = grupos.find((g) => g.id === aberta) ?? null;

  if (carteira.investments.length === 0) {
    return <Vazio titulo="Nenhum investimento" texto="Investimentos dos bancos conectados aparecem aqui e atualizam até 3 vezes por dia." />;
  }
  return (
    <>
      <Vidro style={{ gap: 12 }}>
        <Rotulo>Valor investido hoje</Rotulo>
        <Dinheiro cents={carteira.totalCents} escondido={app.hidden} style={{ fontSize: 28, fontWeight: '600' }} />
        {variacao.deltaCents === null ? (
          <Nota>A variação aparece depois do primeiro dia de histórico.</Nota>
        ) : (
          <Text style={{ fontSize: 14 }}>
            <Text style={{ color: variacao.deltaCents >= 0 ? cor.lima : cor.coral }}>
              {variacao.deltaCents >= 0 ? '↑' : '↓'} {app.hidden ? '•••' : formatSignedCents(variacao.deltaCents)}
              {variacao.ratio === null ? '' : ` (${formatRatio(variacao.ratio)})`}
            </Text>
            <Text style={{ color: cor.suave }}> {rotulo}</Text>
          </Text>
        )}
        {grafico.length > 1 ? (
          <Evolucao pontos={grafico} cdi={serieCdi} />
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <Rosca tamanho={112} partes={grupos.map((g, i) => ({ key: g.id, cents: g.cents, color: corDaFatia(i) }))}>
              <Text style={{ color: cor.suave, fontSize: 11 }}>por tipo</Text>
            </Rosca>
            <View style={{ flex: 1, gap: 6 }}>
              {grupos.map((g, i) => (
                <Linha key={g.id} cor={corDaFatia(i)} nome={g.name} valor={`${String(Math.round(g.share * 100))}%`} />
              ))}
              <Nota>A linha de evolução começa amanhã: o Prumo guarda uma foto da carteira por dia.</Nota>
            </View>
          </View>
        )}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {PERIODOS.map((p) => (
            <Pressable
              key={p.id}
              onPress={() => {
                setPeriodo(p.id);
              }}
              style={{
                height: 40,
                minWidth: 52,
                paddingHorizontal: 12,
                borderRadius: 999,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: p.id === periodo ? cor.lima : 'transparent',
                borderWidth: p.id === periodo ? 0 : 1,
                borderColor: 'rgba(255,255,255,0.3)',
              }}
            >
              <Text style={{ color: p.id === periodo ? cor.tinta : cor.branco, fontWeight: p.id === periodo ? '700' : '400' }}>{p.id}</Text>
            </Pressable>
          ))}
        </View>
        {cdiPeriodo === null || variacao.ratio === null ? null : (
          <Nota>
            CDI no período: {formatRatio(cdiPeriodo)} · sua carteira: {formatRatio(variacao.ratio)}
          </Nota>
        )}
      </Vidro>

      <HistoricoDiario dias={carteira.daily(addDays(hoje, -30))} escondido={app.hidden} />

      {escolhido === null ? (
        <Vidro>
          <Rotulo>Por categoria</Rotulo>
          <View style={{ flexDirection: 'row', height: 10, gap: 3 }}>
            {grupos.map((g, i) => (
              <View key={g.id} style={{ flex: g.cents, backgroundColor: corDaFatia(i), borderRadius: 3 }} />
            ))}
          </View>
          {grupos.map((g, i) => (
            <Pressable
              key={g.id}
              onPress={() => {
                setAberta(g.id);
              }}
              style={[separador, { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 60 }]}
            >
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: corDaFatia(i) }} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ color: cor.branco, fontSize: 15 }}>{g.name}</Text>
                <Rotulo>
                  {g.investments.length} {g.investments.length === 1 ? 'investimento' : 'investimentos'} · {Math.round(g.share * 100)}%
                </Rotulo>
              </View>
              <Dinheiro cents={g.cents} escondido={app.hidden} style={{ fontSize: 14, fontWeight: '600' }} />
              <Text style={{ color: cor.suave }}>›</Text>
            </Pressable>
          ))}
        </Vidro>
      ) : (
        <View style={{ gap: 12 }}>
          <Pressable
            onPress={() => {
              setAberta(null);
            }}
            style={{ alignSelf: 'flex-start', height: 40, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', justifyContent: 'center' }}
          >
            <Text style={{ color: cor.branco }}>‹ Todas as categorias</Text>
          </Pressable>
          <View style={{ paddingHorizontal: 4, gap: 4 }}>
            <Linha
              cor={corDaFatia(Math.max(0, grupos.findIndex((g) => g.id === aberta)))}
              nome={`${escolhido.name} · ${String(Math.round(escolhido.share * 100))}% da carteira`}
              valor=""
              grande
            />
            <Dinheiro cents={escolhido.cents} escondido={app.hidden} style={{ fontSize: 30, fontWeight: '600' }} />
          </View>
          <Vidro style={{ paddingVertical: 4, gap: 0 }}>
            {escolhido.investments.map((inv) => {
              const taxa = describeRate(inv.rate, inv.rate_type, inv.fixed_annual_rate);
              const sub = [investmentSubtypeName(inv.subtype), taxa, inv.issuer].filter((p) => p !== null && p !== '').join(' · ');
              return (
                <View key={inv.id} style={[separador, { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 }]}>
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ color: cor.branco, fontSize: 14 }}>
                      {inv.name}
                    </Text>
                    <Rotulo>{sub === '' ? 'Investimento' : sub}</Rotulo>
                  </View>
                  <Dinheiro cents={inv.gross_cents} escondido={app.hidden} style={{ fontSize: 14, fontWeight: '600' }} />
                </View>
              );
            })}
          </Vidro>
          <Nota>Os valores vêm dos bancos conectados.</Nota>
        </View>
      )}
      <Nota>A variação desconta aportes e resgates. Investimentos atualizam até 3 vezes por dia.</Nota>
    </>
  );
}

function Evolucao({ pontos, cdi }: Readonly<{ pontos: ReadonlyArray<DailyPoint>; cdi: ReadonlyArray<number> }>): React.JSX.Element {
  const [largura, setLargura] = useState(300);
  const altura = 140;
  const valores = [...pontos.map((p) => p.grossCents), ...cdi];
  const max = Math.max(...valores);
  const min = Math.min(...valores);
  const faixa = Math.max(1, max - min);
  const passo = largura / Math.max(1, pontos.length - 1);
  const y = (v: number): number => altura - 8 - ((v - min) / faixa) * (altura - 16);
  const linha = pontos.map((p, i) => `${String(i * passo)},${String(y(p.grossCents))}`).join(' ');
  const linhaCdi = cdi.map((v, i) => `${String(i * passo)},${String(y(v))}`).join(' ');
  return (
    <View
      style={{ gap: 8 }}
      onLayout={(e) => {
        setLargura(e.nativeEvent.layout.width);
      }}
    >
      <Svg width={largura} height={altura}>
        <Polygon points={`0,${String(altura)} ${linha} ${String(largura)},${String(altura)}`} fill="rgba(200,245,60,0.2)" />
        <Polyline points={linha} fill="none" stroke={cor.lima} strokeWidth={2.5} />
        <Polyline points={linhaCdi} fill="none" stroke={cor.branco} strokeWidth={1.5} strokeDasharray="2 4" />
      </Svg>
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <Linha cor={cor.lima} nome="Seus investimentos" valor="" />
        <Linha cor={cor.branco} nome="100% CDI" valor="" />
      </View>
    </View>
  );
}

// Histórico dia a dia: rendimento de cada dia contra o dia anterior e o acumulado desde o
// primeiro dia da lista (ontem +300 e hoje −100 dão 200 acumulados hoje).
function HistoricoDiario({ dias, escondido }: Readonly<{ dias: ReadonlyArray<DailyResult>; escondido: boolean }>): React.JSX.Element {
  const [todos, setTodos] = useState(false);
  const mostrados = todos ? dias : dias.slice(0, 7);
  const sinal = (cents: number): string => (escondido ? 'R$ •••' : formatSignedCents(cents));
  const corDo = (cents: number): string => (cents > 0 ? cor.lima : cents < 0 ? cor.coral : cor.claro);
  return (
    <Vidro style={{ gap: 0 }}>
      <Rotulo>Rendimento dia a dia (últimos 30 dias)</Rotulo>
      {dias.length === 0 ? (
        <Nota>O histórico aparece a partir do segundo dia com a carteira registrada.</Nota>
      ) : (
        <>
          <View style={{ flexDirection: 'row', paddingTop: 10, paddingBottom: 4 }}>
            <Text style={{ flex: 1, color: cor.suave, fontSize: 11 }}>Dia</Text>
            <Text style={{ width: 110, textAlign: 'right', color: cor.suave, fontSize: 11 }}>No dia</Text>
            <Text style={{ width: 110, textAlign: 'right', color: cor.suave, fontSize: 11 }}>Acumulado</Text>
          </View>
          {mostrados.map((d) => {
            const lacuna = addDays(d.date, -1) !== d.previousDate;
            return (
              <View key={d.date} style={[separador, { flexDirection: 'row', alignItems: 'center', minHeight: 48 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: cor.branco, fontSize: 14 }}>{shortDate(d.date)}</Text>
                  {lacuna ? <Rotulo>desde {shortDate(d.previousDate)}</Rotulo> : null}
                </View>
                <Text style={{ width: 110, textAlign: 'right', color: corDo(d.deltaCents), fontSize: 14, fontWeight: '600' }}>{sinal(d.deltaCents)}</Text>
                <Text style={{ width: 110, textAlign: 'right', color: corDo(d.accumulatedCents), fontSize: 14 }}>{sinal(d.accumulatedCents)}</Text>
              </View>
            );
          })}
          {dias.length > 7 ? (
            <Pressable onPress={() => setTodos(!todos)} style={{ paddingTop: 12 }}>
              <Text style={{ color: cor.lima, fontSize: 13, fontWeight: '600' }}>{todos ? 'Ver menos' : 'Ver os 30 dias'}</Text>
            </Pressable>
          ) : null}
          <Nota>Rendimento = valor do dia − valor do dia anterior, sem contar aportes e resgates.</Nota>
        </>
      )}
    </Vidro>
  );
}
