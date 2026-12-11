// Gráficos do Prumo: o círculo colorido das saídas e o fluxo de caixa (entradas → saídas → categorias).
import type { ReactElement } from "react";

import type { InflowGroupId, MonthFlows, OutflowGroupId } from "@/lib/core/flows";
import { formatCents } from "@/lib/core/money";

export const OUTFLOW_COLOR: Readonly<Record<OutflowGroupId, string>> = {
  mes: "var(--lima)",
  faturas: "var(--azul)",
  emprestimos: "var(--cat-5)",
  encargos: "var(--branco)",
  aportes: "var(--lavanda)",
  transferencias: "var(--lilas)",
};

export const INFLOW_COLOR: Readonly<Record<InflowGroupId, string>> = {
  salario: "var(--lima)",
  pix: "var(--azul)",
  rendimentos: "var(--branco)",
  reembolsos: "var(--cat-5)",
  outras: "var(--lavanda)",
};

// Cores das categorias de gasto no fluxo e nas listas, na ordem do maior para o menor.
export const SLICE_COLORS: ReadonlyArray<string> = [
  "var(--ouro)",
  "var(--lilas)",
  "var(--coral)",
  "var(--azul)",
  "var(--menta)",
  "var(--rosa)",
  "var(--cat-5)",
  "var(--lavanda)",
];

export function sliceColor(index: number): string {
  return SLICE_COLORS[index % SLICE_COLORS.length] ?? "var(--lavanda)";
}

export interface DonutPart {
  readonly key: string;
  readonly cents: number;
  readonly color: string;
}

export function Donut({
  parts,
  size,
  label,
  children,
}: Readonly<{
  parts: ReadonlyArray<DonutPart>;
  size: number;
  label: string;
  children?: ReactElement;
}>): ReactElement {
  const total = parts.reduce((sum, part) => sum + Math.max(0, part.cents), 0);
  const gap = parts.length > 1 ? 0.6 : 0;
  let at = 0;
  const stops = parts.flatMap((part) => {
    const share = total === 0 ? 0 : (Math.max(0, part.cents) / total) * 100;
    const from = at;
    at += share;
    return [
      `${part.color} ${from.toFixed(2)}% ${Math.max(from, at - gap).toFixed(2)}%`,
      `transparent ${Math.max(from, at - gap).toFixed(2)}% ${at.toFixed(2)}%`,
    ];
  });
  const background =
    total === 0
      ? "color-mix(in oklab, var(--branco) 12%, transparent)"
      : `conic-gradient(${stops.join(", ")})`;
  const mask = "radial-gradient(farthest-side, transparent 70%, #000 71%)";
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <div
        role="img"
        aria-label={label}
        className="size-full rounded-full"
        style={{ background, mask, WebkitMask: mask }}
      />
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

interface Node {
  readonly key: string;
  readonly label: string;
  readonly cents: number;
  readonly color: string;
  readonly y: number;
  readonly h: number;
  // Espaço que o nó ocupa na coluna: nunca menor que o rótulo (nome + valor).
  readonly slot: number;
}

interface Item {
  readonly key: string;
  readonly label: string;
  readonly cents: number;
  readonly color: string;
}

function ribbon(x1: number, y1: number, x2: number, y2: number, h: number): string {
  const mid = (x1 + x2) / 2;
  return `M${String(x1)},${y1.toFixed(1)}C${String(mid)},${y1.toFixed(1)} ${String(mid)},${y2.toFixed(1)} ${String(x2)},${y2.toFixed(1)}L${String(x2)},${(y2 + h).toFixed(1)}C${String(mid)},${(y2 + h).toFixed(1)} ${String(mid)},${(y1 + h).toFixed(1)} ${String(x1)},${(y1 + h).toFixed(1)}Z`;
}

// Empilha os nós de uma coluna; `starts` pede um topo mínimo por nó (para ficar perto do pai).
function stack(
  items: ReadonlyArray<Item>,
  scale: number,
  top: number,
  gap: number,
  starts: ReadonlyArray<number> = [],
): ReadonlyArray<Node> {
  let y = top;
  return items.map((item, index) => {
    const h = Math.max(2, item.cents * scale);
    const node = { ...item, y: Math.max(y, starts[index] ?? 0), h, slot: Math.max(h, LABEL_SLOT) };
    y = node.y + node.slot + gap;
    return node;
  });
}

function percent(cents: number, base: number): string {
  return base === 0
    ? "0%"
    : `${((cents / base) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

const BODY = 520;
const GAP = 18;
const LABEL_SLOT = 38;
const COLUMNS = [0, 150, 300, 450] as const;
const BAR = 10;
const WIDTH = 600;
const TOP = 12;

// Fluxo de caixa como o da Monarch: de onde veio (tipos de entrada) → tudo o que entrou →
// grupos de saída e o que sobrou → as categorias de cada grupo. Rola para o lado no celular.
export function CashFlow({
  flows,
  hidden,
  monthName,
  openingCents = 0,
}: Readonly<{
  flows: MonthFlows;
  hidden: boolean;
  monthName: string;
  // Saldo das contas no primeiro dia do mês: o dinheiro que já estava lá também pode sair.
  openingCents?: number;
}>): ReactElement {
  const money = (cents: number): string => (hidden ? "R$ •••" : formatCents(cents));
  const opening = Math.max(0, openingCents);
  const available = opening + flows.inCents;
  const total = Math.max(available, flows.outCents);
  const sources: Array<Item> = [
    ...(opening > 0
      ? [{ key: "in-inicio", label: "Já estava em conta", cents: opening, color: "var(--lilas)" }]
      : []),
    ...flows.inflows.map((group) => ({
      key: `in-${group.id}`,
      label: group.name,
      cents: group.cents,
      color: INFLOW_COLOR[group.id],
    })),
  ];
  if (flows.outCents > available) {
    sources.push({
      key: "in-saldo",
      label: "Do saldo",
      cents: flows.outCents - available,
      color: "var(--coral)",
    });
  }
  const groups: Array<Item> = flows.outflows.map((group) => ({
    key: group.id,
    label: group.name,
    cents: group.cents,
    color: OUTFLOW_COLOR[group.id],
  }));
  const remaining = available - flows.outCents;
  if (remaining > 0) {
    groups.push({
      key: "sobrou",
      label: opening > 0 ? "Ficou em conta" : "Sobrou",
      cents: remaining,
      color: "var(--lima)",
    });
  }
  const gaps = Math.max(sources.length, groups.length, 1) - 1;
  const scale = total === 0 ? 0 : (BODY - GAP * gaps) / total;
  const left = stack(sources, scale, TOP, GAP);
  const centerHeight = Math.max(2, total * scale);
  const center: Node = {
    key: "entradas",
    label: opening > 0 || flows.inCents < flows.outCents ? "Entradas e saldo" : "Entradas",
    cents: total,
    color: "var(--lima)",
    y: TOP + Math.max(0, (BODY - centerHeight) / 2 - 40),
    h: centerHeight,
    slot: Math.max(centerHeight, LABEL_SLOT),
  };
  const middle = stack(groups, scale, TOP, GAP);
  // Só abre em categorias o grupo que tem mais de uma (senão a coluna repete o grupo).
  const opened = flows.outflows.filter(
    (group) => flows.outflowChildren.filter((child) => child.group === group.id).length > 1,
  );
  const childItems = opened.flatMap((group) =>
    flows.outflowChildren
      .filter((child) => child.group === group.id)
      .map((child) => ({
        key: `${group.id}-${child.key}`,
        label: child.name,
        cents: child.cents,
        color: OUTFLOW_COLOR[group.id],
        parent: group.id,
      })),
  );
  const right = stack(
    childItems,
    scale,
    TOP,
    GAP / 2,
    childItems.map((item) => middle.find((node) => node.key === item.parent)?.y ?? 0),
  );

  const links: Array<{ key: string; path: string; color: string }> = [];
  let centerIn = center.y;
  for (const node of left) {
    const h = node.cents * scale;
    links.push({
      key: `a-${node.key}`,
      path: ribbon(COLUMNS[0] + BAR, node.y, COLUMNS[1], centerIn, h),
      color: node.color,
    });
    centerIn += h;
  }
  let centerOut = center.y;
  for (const node of middle) {
    const h = node.cents * scale;
    links.push({
      key: `b-${node.key}`,
      path: ribbon(COLUMNS[1] + BAR, centerOut, COLUMNS[2], node.y, h),
      color: node.color,
    });
    centerOut += h;
  }
  const used = new Map<string, number>();
  childItems.forEach((item, index) => {
    const parent = middle.find((node) => node.key === item.parent);
    const node = right[index];
    if (parent === undefined || node === undefined) {
      return;
    }
    const from = parent.y + (used.get(item.parent) ?? 0);
    const h = item.cents * scale;
    used.set(item.parent, (used.get(item.parent) ?? 0) + h);
    links.push({
      key: `c-${item.key}`,
      path: ribbon(COLUMNS[2] + BAR, from, COLUMNS[3], node.y, h),
      color: item.color,
    });
  });

  const all = [...left, center, ...middle, ...right];
  const height = Math.ceil(Math.max(BODY + TOP, ...all.map((node) => node.y + node.slot + 28)));
  const label = (node: Node, x: number): ReactElement => {
    const y = node.h < LABEL_SLOT ? node.y + 13 : node.y + node.h / 2;
    return (
      <g key={`t-${node.key}`}>
        <text x={x} y={y - 2} className="fill-white text-[12px] font-semibold">
          {node.label}
        </text>
        <text x={x} y={y + 13} className="fill-claro text-[11px]">
          {money(node.cents)} · {percent(node.cents, total)}
        </text>
      </g>
    );
  };

  return (
    <div
      role="region"
      aria-label="Fluxo de caixa, arraste para o lado"
      tabIndex={0}
      className="no-scrollbar -mx-1 overflow-x-auto px-1"
    >
      <svg
        width={WIDTH}
        height={height}
        viewBox={`0 0 ${String(WIDTH)} ${String(height)}`}
        role="img"
        aria-label={`Fluxo de caixa de ${monthName}: entraram ${money(flows.inCents)} e saíram ${money(flows.outCents)}`}
      >
        {links.map((link) => (
          <path key={link.key} d={link.path} fill={link.color} fillOpacity={0.28} />
        ))}
        {left.map((node) => (
          <rect
            key={`r-${node.key}`}
            x={COLUMNS[0]}
            y={node.y}
            width={BAR}
            height={node.h}
            rx={2}
            fill={node.color}
          />
        ))}
        <rect
          x={COLUMNS[1]}
          y={center.y}
          width={BAR}
          height={center.h}
          rx={2}
          fill={center.color}
        />
        {middle.map((node) => (
          <rect
            key={`r-${node.key}`}
            x={COLUMNS[2]}
            y={node.y}
            width={BAR}
            height={node.h}
            rx={2}
            fill={node.color}
          />
        ))}
        {right.map((node) => (
          <rect
            key={`r-${node.key}`}
            x={COLUMNS[3]}
            y={node.y}
            width={BAR}
            height={node.h}
            rx={2}
            fill={node.color}
          />
        ))}
        <g className="[paint-order:stroke] [stroke:var(--tinta)] [stroke-opacity:0.55] [stroke-width:3px]">
          {left.map((node) => label(node, COLUMNS[0] + 16))}
          {label(center, COLUMNS[1] + 16)}
          {middle.map((node) => label(node, COLUMNS[2] + 16))}
          {right.map((node) => label(node, COLUMNS[3] + 16))}
        </g>
      </svg>
    </div>
  );
}
