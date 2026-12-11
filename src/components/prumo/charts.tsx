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
  propria: "var(--menta)",
};

export const INFLOW_COLOR: Readonly<Record<InflowGroupId, string>> = {
  salario: "var(--lima)",
  pix: "var(--azul)",
  rendimentos: "var(--branco)",
  reembolsos: "var(--cat-5)",
  outras: "var(--lavanda)",
  propria: "var(--menta)",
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
}

function ribbon(x1: number, y1: number, x2: number, y2: number, h: number): string {
  const mid = (x1 + x2) / 2;
  return `M${String(x1)},${y1.toFixed(1)}C${String(mid)},${y1.toFixed(1)} ${String(mid)},${y2.toFixed(1)} ${String(x2)},${y2.toFixed(1)}L${String(x2)},${(y2 + h).toFixed(1)}C${String(mid)},${(y2 + h).toFixed(1)} ${String(mid)},${(y1 + h).toFixed(1)} ${String(x1)},${(y1 + h).toFixed(1)}Z`;
}

function stack(
  items: ReadonlyArray<{ key: string; label: string; cents: number; color: string }>,
  scale: number,
  top: number,
  gap: number,
): ReadonlyArray<Node> {
  let y = top;
  return items.map((item) => {
    const h = Math.max(2, item.cents * scale);
    const node = { ...item, y, h };
    y += h + gap;
    return node;
  });
}

function percent(cents: number, base: number): string {
  return base === 0
    ? "0%"
    : `${((cents / base) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

const HEIGHT = 560;
const GAP = 18;
const COLUMN = [0, 140, 290] as const;
const BAR = 10;

// Fluxo de caixa no formato de "rio": o que entrou se divide entre os tipos de saída e o que sobrou,
// e os gastos do mês se abrem por categoria. Largo de propósito: rola para o lado no celular.
export function CashFlow({
  flows,
  hidden,
  monthName,
}: Readonly<{ flows: MonthFlows; hidden: boolean; monthName: string }>): ReactElement {
  const money = (cents: number): string => (hidden ? "R$ •••" : formatCents(cents));
  const source = Math.max(flows.inCents, flows.outCents);
  const middle = [
    ...flows.outflows.map((group) => ({
      key: group.id,
      label: group.name,
      cents: group.cents,
      color: OUTFLOW_COLOR[group.id],
    })),
    ...(flows.leftCents > 0
      ? [{ key: "sobrou", label: "Sobrou", cents: flows.leftCents, color: "var(--lima)" }]
      : []),
  ];
  const top = flows.monthCategories.slice(0, 6);
  const rest = flows.monthCategories.slice(6).reduce((sum, slice) => sum + slice.cents, 0);
  const right = [
    ...top.map((slice, index) => ({
      key: slice.id,
      label: slice.name,
      cents: slice.cents,
      color: sliceColor(index),
    })),
    ...(rest > 0 ? [{ key: "resto", label: "Outras", cents: rest, color: "var(--lavanda)" }] : []),
  ];
  const usable = HEIGHT - GAP * Math.max(middle.length - 1, right.length - 1, 0) - 40;
  const scale = source === 0 ? 0 : usable / source;
  const sourceNode: Node = {
    key: "entradas",
    label: flows.inCents >= flows.outCents ? "Entradas" : "Entradas e saldo",
    cents: source,
    color: "var(--lima)",
    y: 40,
    h: Math.max(2, source * scale),
  };
  const middleNodes = stack(middle, scale, 20, GAP);
  const monthNode = middleNodes.find((node) => node.key === "mes");
  const rightNodes = stack(right, scale, monthNode?.y ?? 20, GAP);

  let sourceAt = sourceNode.y;
  const left = middleNodes.map((node) => {
    const h = node.cents * scale;
    const path = ribbon(COLUMN[0] + BAR, sourceAt, COLUMN[1], node.y, h);
    sourceAt += h;
    return { key: node.key, path, color: node.color };
  });
  let monthAt = monthNode?.y ?? 0;
  const links = rightNodes.map((node) => {
    const h = node.cents * scale;
    const path = ribbon(COLUMN[1] + BAR, monthAt, COLUMN[2], node.y, h);
    monthAt += h;
    return { key: node.key, path, color: node.color };
  });

  const height = Math.ceil(
    Math.max(
      HEIGHT,
      ...[sourceNode, ...middleNodes, ...rightNodes].map((node) => node.y + node.h + 24),
    ),
  );
  const label = (node: Node, x: number): ReactElement => {
    const y = node.y + node.h / 2;
    return (
      <g key={`t-${node.key}`}>
        <text x={x} y={y - 2} className="fill-white text-[12px] font-semibold">
          {node.label}
        </text>
        <text x={x} y={y + 13} className="fill-claro text-[11px]">
          {money(node.cents)} · {percent(node.cents, source)}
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
        width={422}
        height={height}
        viewBox={`0 0 422 ${String(height)}`}
        role="img"
        aria-label={`Fluxo de caixa de ${monthName}: entraram ${money(flows.inCents)} e saíram ${money(flows.outCents)}`}
      >
        {left.map((link) => (
          <path key={`l-${link.key}`} d={link.path} fill={link.color} fillOpacity={0.3} />
        ))}
        {links.map((link) => (
          <path key={`r-${link.key}`} d={link.path} fill={link.color} fillOpacity={0.3} />
        ))}
        <rect
          x={COLUMN[0]}
          y={sourceNode.y}
          width={BAR}
          height={sourceNode.h}
          rx={2}
          fill={sourceNode.color}
        />
        {middleNodes.map((node) => (
          <rect
            key={`m-${node.key}`}
            x={COLUMN[1]}
            y={node.y}
            width={BAR}
            height={node.h}
            rx={2}
            fill={node.color}
          />
        ))}
        {rightNodes.map((node) => (
          <rect
            key={`c-${node.key}`}
            x={COLUMN[2]}
            y={node.y}
            width={BAR}
            height={node.h}
            rx={2}
            fill={node.color}
          />
        ))}
        <g className="[paint-order:stroke] [stroke:var(--tinta)] [stroke-opacity:0.55] [stroke-width:3px]">
          {label(sourceNode, COLUMN[0] + 16)}
          {middleNodes.map((node) => label(node, COLUMN[1] + 16))}
          {rightNodes.map((node) => label(node, COLUMN[2] + 16))}
        </g>
      </svg>
    </div>
  );
}
