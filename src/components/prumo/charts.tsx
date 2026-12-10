// Gráficos do design: rosca de saídas (Início) e fluxo de caixa (Saídas).
import { useId } from "react";
import type { ReactElement } from "react";

import type { SankeyLink, SankeyNode } from "@/lib/core/sankey";
import { layoutSankey } from "@/lib/core/sankey";
import { formatCents, HIDDEN_VALUE } from "@/lib/core/money";

export const CHART_COLORS = [
  "var(--cat-2)",
  "var(--cat-4)",
  "var(--cat-6)",
  "var(--cat-8)",
  "var(--cat-3)",
  "var(--cat-5)",
  "var(--cat-7)",
  "var(--cat-1)",
] as const;

export function chartColor(index: number): string {
  return CHART_COLORS[index % CHART_COLORS.length] ?? "var(--cat-2)";
}

export interface DonutPart {
  readonly id: string;
  readonly cents: number;
  readonly color: string;
}

export function Donut({
  parts,
  size,
  label,
}: Readonly<{ parts: ReadonlyArray<DonutPart>; size: number; label: string }>): ReactElement {
  const total = parts.reduce((sum, part) => sum + part.cents, 0);
  const radius = 15.9155;
  let start = 0;
  return (
    <svg viewBox="0 0 42 42" width={size} height={size} role="img" aria-label={label}>
      <circle
        cx="21"
        cy="21"
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.12"
        strokeWidth="6"
      />
      {total === 0
        ? null
        : parts.map((part) => {
            const share = (part.cents / total) * 100;
            const offset = 25 - start;
            start += share;
            return (
              <circle
                key={part.id}
                cx="21"
                cy="21"
                r={radius}
                fill="none"
                stroke={part.color}
                strokeWidth="6"
                strokeDasharray={`${String(Math.max(0, share - 0.8))} ${String(100 - Math.max(0, share - 0.8))}`}
                strokeDashoffset={String(offset)}
              />
            );
          })}
    </svg>
  );
}

function percent(cents: number, total: number): string {
  if (total === 0) {
    return "0%";
  }
  return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format((cents / total) * 100)}%`;
}

export function CashFlowChart({
  columns,
  links,
  totalCents,
  hidden,
  label,
}: Readonly<{
  columns: ReadonlyArray<ReadonlyArray<SankeyNode>>;
  links: ReadonlyArray<SankeyLink>;
  totalCents: number;
  hidden: boolean;
  label: string;
}>): ReactElement {
  const base = useId();
  const biggestColumn = Math.max(1, ...columns.map((column) => column.length));
  const usable = 430 - (biggestColumn - 1) * 20;
  const layout = layoutSankey(columns, links, {
    columnX: [0, 140, 290].slice(0, columns.length),
    barWidth: 10,
    pxPerCent: totalCents === 0 ? 0 : usable / totalCents,
    gap: 20,
    minHeight: 2,
    top: 20,
    labelWidth: 122,
  });
  return (
    <svg
      width={layout.width}
      height={layout.height}
      viewBox={`0 0 ${String(layout.width)} ${String(layout.height)}`}
      role="img"
      aria-label={label}
      className="block font-sans"
    >
      <defs>
        {layout.links.map((link, index) => (
          <linearGradient
            key={`${link.from}-${link.to}`}
            id={`${base}-${String(index)}`}
            x1="0"
            x2="1"
          >
            <stop offset="0" stopColor={link.fromColor} stopOpacity="0.38" />
            <stop offset="1" stopColor={link.toColor} stopOpacity="0.38" />
          </linearGradient>
        ))}
      </defs>
      {layout.links.map((link, index) => (
        <path
          key={`${link.from}-${link.to}`}
          d={link.path}
          fill={`url(#${base}-${String(index)})`}
        />
      ))}
      {layout.nodes.map((node) => (
        <rect
          key={node.id}
          x={node.x}
          y={node.y}
          width="10"
          height={node.height}
          rx="2"
          fill={node.color}
        />
      ))}
      {layout.nodes.map((node) => {
        const middle = node.y + node.height / 2;
        return (
          <g key={node.id} stroke="var(--tinta)" strokeOpacity="0.55" strokeWidth="3">
            <text
              x={node.x + 16}
              y={middle - 3}
              fill="var(--branco)"
              fontSize="12"
              fontWeight="600"
              style={{ paintOrder: "stroke" }}
            >
              {node.name}
            </text>
            <text
              x={node.x + 16}
              y={middle + 12}
              fill="var(--claro)"
              fontSize="11"
              style={{ paintOrder: "stroke" }}
            >
              {hidden ? HIDDEN_VALUE : formatCents(node.cents)} · {percent(node.cents, totalCents)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
