// Fluxo de caixa (o mesmo diagrama do site): de onde veio → tudo o que entrou → grupos de
// saída e o que sobrou → as categorias de cada grupo. Rola para o lado.
import { ScrollView } from 'react-native';
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg';

import type { MonthFlows } from '../../src/lib/core/flows';
import { formatCents } from '../../src/lib/core/money';
import { COR_ENTRADA, COR_SAIDA } from './cores-fluxo';
import { cor } from './theme';

interface Item {
  readonly key: string;
  readonly label: string;
  readonly cents: number;
  readonly color: string;
}

interface No extends Item {
  readonly y: number;
  readonly h: number;
  readonly slot: number;
}

const BODY = 520;
const GAP = 18;
const LABEL_SLOT = 38;
const COLUMNS = [0, 150, 300, 450] as const;
const BAR = 10;
const WIDTH = 600;
const TOP = 12;

function fita(x1: number, y1: number, x2: number, y2: number, h: number): string {
  const m = (x1 + x2) / 2;
  return `M${String(x1)},${y1.toFixed(1)}C${String(m)},${y1.toFixed(1)} ${String(m)},${y2.toFixed(1)} ${String(x2)},${y2.toFixed(1)}L${String(x2)},${(y2 + h).toFixed(1)}C${String(m)},${(y2 + h).toFixed(1)} ${String(m)},${(y1 + h).toFixed(1)} ${String(x1)},${(y1 + h).toFixed(1)}Z`;
}

function empilhar(itens: ReadonlyArray<Item>, escala: number, topo: number, vao: number, inicios: ReadonlyArray<number> = []): ReadonlyArray<No> {
  let y = topo;
  return itens.map((item, i) => {
    const h = Math.max(2, item.cents * escala);
    const no = { ...item, y: Math.max(y, inicios[i] ?? 0), h, slot: Math.max(h, LABEL_SLOT) };
    y = no.y + no.slot + vao;
    return no;
  });
}

function porcento(cents: number, base: number): string {
  return base === 0 ? '0%' : `${((cents / base) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
}

export function FluxoDeCaixa({
  fluxos,
  escondido,
  abertura = 0,
}: Readonly<{ fluxos: MonthFlows; escondido: boolean; abertura?: number }>): React.JSX.Element {
  const dinheiro = (cents: number): string => (escondido ? 'R$ •••' : formatCents(cents));
  const inicio = Math.max(0, abertura);
  const disponivel = inicio + fluxos.inCents;
  const total = Math.max(disponivel, fluxos.outCents);
  const origens: Array<Item> = [
    ...(inicio > 0 ? [{ key: 'in-inicio', label: 'Já estava em conta', cents: inicio, color: cor.lilas }] : []),
    ...fluxos.inflows.map((g) => ({ key: `in-${g.id}`, label: g.name, cents: g.cents, color: COR_ENTRADA[g.id] })),
  ];
  if (fluxos.outCents > disponivel) {
    origens.push({ key: 'in-saldo', label: 'Do saldo', cents: fluxos.outCents - disponivel, color: cor.coral });
  }
  const grupos: Array<Item> = fluxos.outflows.map((g) => ({ key: g.id, label: g.name, cents: g.cents, color: COR_SAIDA[g.id] }));
  const sobra = disponivel - fluxos.outCents;
  if (sobra > 0) {
    grupos.push({ key: 'sobrou', label: inicio > 0 ? 'Ficou em conta' : 'Sobrou', cents: sobra, color: cor.lima });
  }
  const vaos = Math.max(origens.length, grupos.length, 1) - 1;
  const escala = total === 0 ? 0 : (BODY - GAP * vaos) / total;
  const esquerda = empilhar(origens, escala, TOP, GAP);
  const alturaCentro = Math.max(2, total * escala);
  const centro: No = {
    key: 'entradas',
    label: inicio > 0 || fluxos.inCents < fluxos.outCents ? 'Entradas e saldo' : 'Entradas',
    cents: total,
    color: cor.lima,
    y: TOP + Math.max(0, (BODY - alturaCentro) / 2 - 40),
    h: alturaCentro,
    slot: Math.max(alturaCentro, LABEL_SLOT),
  };
  const meio = empilhar(grupos, escala, TOP, GAP);
  const abertos = fluxos.outflows.filter((g) => fluxos.outflowChildren.filter((c) => c.group === g.id).length > 1);
  const filhos = abertos.flatMap((g) =>
    fluxos.outflowChildren
      .filter((c) => c.group === g.id)
      .map((c) => ({ key: `${g.id}-${c.key}`, label: c.name, cents: c.cents, color: COR_SAIDA[g.id], parent: g.id })),
  );
  const direita = empilhar(
    filhos,
    escala,
    TOP,
    GAP / 2,
    filhos.map((f) => meio.find((n) => n.key === f.parent)?.y ?? 0),
  );

  const fitas: Array<{ key: string; d: string; color: string }> = [];
  let entra = centro.y;
  for (const no of esquerda) {
    const h = no.cents * escala;
    fitas.push({ key: `a-${no.key}`, d: fita(COLUMNS[0] + BAR, no.y, COLUMNS[1], entra, h), color: no.color });
    entra += h;
  }
  let sai = centro.y;
  for (const no of meio) {
    const h = no.cents * escala;
    fitas.push({ key: `b-${no.key}`, d: fita(COLUMNS[1] + BAR, sai, COLUMNS[2], no.y, h), color: no.color });
    sai += h;
  }
  const usado = new Map<string, number>();
  filhos.forEach((f, i) => {
    const pai = meio.find((n) => n.key === f.parent);
    const no = direita[i];
    if (pai === undefined || no === undefined) {
      return;
    }
    const de = pai.y + (usado.get(f.parent) ?? 0);
    const h = f.cents * escala;
    usado.set(f.parent, (usado.get(f.parent) ?? 0) + h);
    fitas.push({ key: `c-${f.key}`, d: fita(COLUMNS[2] + BAR, de, COLUMNS[3], no.y, h), color: f.color });
  });

  const todos = [...esquerda, centro, ...meio, ...direita];
  const altura = Math.ceil(Math.max(BODY + TOP, ...todos.map((n) => n.y + n.slot + 28)));
  const barra = (no: No, x: number): React.JSX.Element => (
    <Rect key={`r-${no.key}`} x={x} y={no.y} width={BAR} height={no.h} rx={2} fill={no.color} />
  );
  // Texto com contorno escuro por baixo (o contorno primeiro, o texto por cima) para ler sobre as fitas.
  const linha = (x: number, y: number, texto: string, cheio: string, tamanho: number, peso: '400' | '600'): React.JSX.Element => (
    <G>
      <SvgText x={x} y={y} fill={cor.tinta} fontSize={tamanho} fontWeight={peso} stroke={cor.tinta} strokeOpacity={0.55} strokeWidth={3}>
        {texto}
      </SvgText>
      <SvgText x={x} y={y} fill={cheio} fontSize={tamanho} fontWeight={peso}>
        {texto}
      </SvgText>
    </G>
  );
  const rotulo = (no: No, x: number): React.JSX.Element => {
    const y = no.h < LABEL_SLOT ? no.y + 13 : no.y + no.h / 2;
    return (
      <G key={`t-${no.key}`}>
        {linha(x, y - 2, no.label, cor.branco, 12, '600')}
        {linha(x, y + 13, `${dinheiro(no.cents)} · ${porcento(no.cents, total)}`, cor.claro, 11, '400')}
      </G>
    );
  };

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -4 }}>
      <Svg width={WIDTH} height={altura} viewBox={`0 0 ${String(WIDTH)} ${String(altura)}`}>
        {fitas.map((f) => (
          <Path key={f.key} d={f.d} fill={f.color} fillOpacity={0.28} />
        ))}
        {esquerda.map((n) => barra(n, COLUMNS[0]))}
        {barra(centro, COLUMNS[1])}
        {meio.map((n) => barra(n, COLUMNS[2]))}
        {direita.map((n) => barra(n, COLUMNS[3]))}
        {esquerda.map((n) => rotulo(n, COLUMNS[0] + 16))}
        {rotulo(centro, COLUMNS[1] + 16)}
        {meio.map((n) => rotulo(n, COLUMNS[2] + 16))}
        {direita.map((n) => rotulo(n, COLUMNS[3] + 16))}
      </Svg>
    </ScrollView>
  );
}
