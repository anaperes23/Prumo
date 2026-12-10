// Posições do gráfico de fluxo de caixa (Sankey): colunas de barras ligadas por faixas proporcionais ao valor.
export interface SankeyNode {
  readonly id: string;
  readonly name: string;
  readonly cents: number;
  readonly color: string;
}

export interface SankeyLink {
  readonly from: string;
  readonly to: string;
  readonly cents: number;
}

export interface PlacedNode extends SankeyNode {
  readonly x: number;
  readonly y: number;
  readonly height: number;
}

export interface PlacedLink {
  readonly from: string;
  readonly to: string;
  readonly fromColor: string;
  readonly toColor: string;
  readonly path: string;
}

export interface SankeyLayout {
  readonly width: number;
  readonly height: number;
  readonly nodes: ReadonlyArray<PlacedNode>;
  readonly links: ReadonlyArray<PlacedLink>;
}

export interface SankeyOptions {
  readonly columnX: ReadonlyArray<number>;
  readonly barWidth: number;
  readonly pxPerCent: number;
  readonly gap: number;
  readonly minHeight: number;
  readonly top: number;
  readonly labelWidth: number;
}

function round(value: number): string {
  return String(Math.round(value * 10) / 10);
}

// Faixa curva de (x0, y0..y0+h0) até (x1, y1..y1+h1).
export function bandPath(
  x0: number,
  y0: number,
  h0: number,
  x1: number,
  y1: number,
  h1: number,
): string {
  const xm = (x0 + x1) / 2;
  return [
    `M${round(x0)},${round(y0)}`,
    `C${round(xm)},${round(y0)} ${round(xm)},${round(y1)} ${round(x1)},${round(y1)}`,
    `L${round(x1)},${round(y1 + h1)}`,
    `C${round(xm)},${round(y1 + h1)} ${round(xm)},${round(y0 + h0)} ${round(x0)},${round(y0 + h0)}`,
    "Z",
  ].join("");
}

// Cada coluna empilha seus nós de cima para baixo; cada ligação sai do nó de origem na ordem em que aparece.
export function layoutSankey(
  columns: ReadonlyArray<ReadonlyArray<SankeyNode>>,
  links: ReadonlyArray<SankeyLink>,
  options: SankeyOptions,
): SankeyLayout {
  const size = (cents: number): number => Math.max(options.minHeight, cents * options.pxPerCent);
  const placed = new Map<string, PlacedNode>();
  let bottom = options.top;
  columns.forEach((column, index) => {
    let y = options.top;
    for (const node of column) {
      const height = size(node.cents);
      placed.set(node.id, { ...node, x: options.columnX[index] ?? 0, y, height });
      y += height + options.gap;
    }
    bottom = Math.max(bottom, y - options.gap);
  });
  const outUsed = new Map<string, number>();
  const inUsed = new Map<string, number>();
  const placedLinks: Array<PlacedLink> = [];
  for (const link of links) {
    const from = placed.get(link.from);
    const to = placed.get(link.to);
    if (from === undefined || to === undefined || link.cents <= 0) {
      continue;
    }
    const fromShare = from.cents === 0 ? 0 : (link.cents / from.cents) * from.height;
    const toShare = to.cents === 0 ? 0 : (link.cents / to.cents) * to.height;
    const fromY = from.y + (outUsed.get(from.id) ?? 0);
    const toY = to.y + (inUsed.get(to.id) ?? 0);
    outUsed.set(from.id, (outUsed.get(from.id) ?? 0) + fromShare);
    inUsed.set(to.id, (inUsed.get(to.id) ?? 0) + toShare);
    placedLinks.push({
      from: from.id,
      to: to.id,
      fromColor: from.color,
      toColor: to.color,
      path: bandPath(from.x + options.barWidth, fromY, fromShare, to.x, toY, toShare),
    });
  }
  const lastX = Math.max(0, ...options.columnX);
  return {
    width: lastX + options.barWidth + options.labelWidth,
    height: bottom + options.top,
    nodes: Array.from(placed.values()),
    links: placedLinks,
  };
}
